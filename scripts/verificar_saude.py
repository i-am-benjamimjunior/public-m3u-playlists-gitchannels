#!/usr/bin/env python3
"""Verificação de saúde das playlists candidatas do Gitchannels.

Corre APENAS nos runners do GitHub Actions (ver
.github/workflows/verificar-saude.yml): é lá que os pedidos HTTP a
playlists/streams acontecem, nunca na máquina local. Localmente só se
corre com --dry-run (fixtures simuladas, zero rede).

Desenho: lê data/candidatas.csv se existir; se não existir, lê
data/aprovados_site.csv e aplica o funil aqui dentro. Assim o workflow
nunca parte por falta do ficheiro de candidatas e o funil fica
versionado/testado junto do verificador.

Por playlist: descarrega a playlist (limite de tamanho, timeout curto),
extrai canais HTTPS, amostra até 5 de forma determinística (espaçada,
inclui primeiro e último) e testa cada canal seguindo o manifesto HLS
até 2 níveis. Classificação por canal:
  toca      2xx + CORS compatível + manifesto/segmento legível
  morto     HTTP 404/410
  bloqueado HTTP 401/403/451, sem CORS compatível, ou redirect/variante
            para http:// (mixed content no navegador)
  incerto   timeout/rede/SSL, 5xx, 429, HTML em vez de stream, vazio, ...

Veredito por playlist:
  fica     >= 1 canal amostrado toca
  arquivar amostra >= 3 e todos morto/bloqueado, sem incertos
  incerta  tudo o resto (incl. playlist que nem descarrega: fica o
           detalhe registado, sem arquivar às cegas)

Saída: data/saude.json (data ISO, resumo, por playlist: num, veredito,
contagens). Só stdlib. Um pedido por canal amostrado + seguimento do
manifesto (máx. 2 níveis); sem retries, sem martelar.
"""
import argparse
import csv
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

ORIGIN = "https://i-am-benjamimjunior.github.io"
UA = ("GitchannelsHealthCheck/1.0 "
      "(+https://github.com/i-am-benjamimjunior/public-m3u-playlists-gitchannels)")
AMOSTRA = 5
PLAYLIST_MAX_BYTES = 8 * 1024 * 1024
CANAL_MAX_BYTES = 64 * 1024
LINHA_MAX = 16384  # URLs com token JWT (ex.: Pluto) passam de 2800 chars
CTX = ssl.create_default_context()


class HttpStatusError(Exception):
    def __init__(self, code):
        super().__init__(f"HTTP {code}")
        self.code = code


class FetchError(Exception):
    """Timeout, DNS, SSL, ligação recusada, etc. (sem status HTTP)."""


def fetch_http(url, max_bytes, timeout, range_header=False):
    """Devolve (status, headers, body, url_final). Levanta HttpStatusError
    para HTTP >= 400 e FetchError para falhas de rede."""
    headers = {"User-Agent": UA, "Origin": ORIGIN, "Accept": "*/*"}
    if range_header:
        headers["Range"] = f"bytes=0-{max_bytes - 1}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=CTX) as resp:
            return resp.status, resp.headers, resp.read(max_bytes), resp.geturl()
    except urllib.error.HTTPError as e:
        raise HttpStatusError(e.code) from None
    except Exception as e:  # URLError, timeout, ssl.SSLError, ...
        raise FetchError(type(e).__name__) from None


def cors_ok(headers):
    """Access-Control-Allow-Origin compatível com a origem do site ou '*'."""
    if headers is None:
        return False
    get = headers.get if hasattr(headers, "get") else lambda k: None
    acao = (get("Access-Control-Allow-Origin") or "").strip()
    return acao == "*" or acao == ORIGIN


def classificar_status(code):
    if code in (404, 410):
        return "morto"
    if code in (401, 403, 451):
        return "bloqueado"
    return "incerto"


def _uris_manifesto(texto):
    uris = [l.strip() for l in texto.splitlines()
            if l.strip() and not l.strip().startswith("#")]
    if not uris:  # variantes só em atributos URI="..." (EXT-X-MEDIA etc.)
        uris = re.findall(r'URI="([^"]+)"', texto)
    return [u for u in uris if len(u) <= LINHA_MAX]


def _parece_html(headers, body):
    ctype = ""
    if headers is not None and hasattr(headers, "get"):
        ctype = (headers.get("Content-Type") or "").lower()
    if "html" in ctype:
        return True
    return body[:512].decode("utf-8", "replace").lstrip().lower().startswith(
        ("<!doctype", "<html"))


def probe_channel(url, fetch=fetch_http, timeout=7):
    """Testa um canal. Devolve (classe, status_http_ou_None, detalhe).

    Segue manifesto HLS até 2 níveis: canal -> variante -> segmento.
    Para em cada nível se o CORS falhar (o navegador não leria mais nada).
    """
    atual, status = url, None
    for nivel in range(3):  # 0 = canal, 1..2 = seguimentos do manifesto
        if urlparse(atual).scheme != "https":
            return "bloqueado", status, "http_mixed_content"
        try:
            status, headers, body, final = fetch(
                atual, CANAL_MAX_BYTES, timeout, range_header=True)
        except HttpStatusError as e:
            return classificar_status(e.code), e.code, f"http_{e.code}"
        except FetchError as e:
            return "incerto", None, str(e) or "rede"
        if urlparse(final).scheme != "https":
            return "bloqueado", status, "redirect_http"
        if not cors_ok(headers):
            return "bloqueado", status, "sem_cors"
        texto = body.decode("utf-8", "replace")
        if "#EXTM3U" in texto[:2000]:
            uris = _uris_manifesto(texto)
            if not uris:
                return "incerto", status, "manifesto_sem_uris"
            if nivel == 2:
                # 2 níveis seguidos, tudo 200+CORS: evidência suficiente.
                return "toca", status, "manifesto_2_niveis"
            atual = urljoin(final, uris[0])
            continue
        if _parece_html(headers, body):
            return "incerto", status, "html_em_vez_de_stream"
        if body:
            return "toca", status, "segmento_directo" if nivel else "resposta_directa"
        return "incerto", status, "corpo_vazio"
    return "incerto", status, "niveis_esgotados"  # inalcançável


def amostra_espacada(canais, n=AMOSTRA):
    """Até n canais, determinístico: índices espaçados incl. extremos."""
    if len(canais) <= n:
        return list(canais)
    idx = sorted({round(i * (len(canais) - 1) / (n - 1)) for i in range(n)})
    return [canais[i] for i in idx]


def extrair_canais_https(texto):
    vistos, canais = set(), []
    for linha in texto.splitlines():
        u = linha.strip()
        if u.lower().startswith("https://") and len(u) <= LINHA_MAX and u not in vistos:
            vistos.add(u)
            canais.append(u)
    return canais


def veredito(contagens, amostra):
    if contagens.get("toca", 0) >= 1:
        return "fica"
    if (amostra >= 3 and contagens.get("incerto", 0) == 0
            and contagens.get("morto", 0) + contagens.get("bloqueado", 0) == amostra):
        return "arquivar"
    return "incerta"


def _num(valor):
    try:
        return float(str(valor).replace(",", ".") or 0)
    except (TypeError, ValueError):
        return 0.0


def fora_do_funil(row):
    """Critérios do funil local (etapa 1, 2026-12-25). Devolve motivo ou ''."""
    caminho = row.get("Caminho no Repo", "") or ""
    entradas = _num(row.get("Canais / Entradas"))
    https = _num(row.get("Streams HTTPS"))
    if caminho.startswith("locales/"):
        return "duplicada locales/"
    if caminho.startswith(("sources/", "raw/")):
        return "duplicada sources/raw"
    if entradas == 1:
        return "playlist de 1 canal"
    if entradas > 100 and https / entradas < 0.10:
        return "fraca: <10% HTTPS"
    if https <= 2 and entradas > 10:
        return "quase nada HTTPS"
    return ""


def carregar_candidatas(raiz, fonte="auto"):
    """Devolve (rows, descricao_da_fonte)."""
    candidatas = raiz / "data" / "candidatas.csv"
    aprovados = raiz / "data" / "aprovados_site.csv"
    if fonte == "candidatas" or (fonte == "auto" and candidatas.exists()):
        with open(candidatas, encoding="utf-8", newline="") as f:
            return list(csv.DictReader(f)), "data/candidatas.csv"
    with open(aprovados, encoding="utf-8", newline="") as f:
        rows = [r for r in csv.DictReader(f) if not fora_do_funil(r)]
    return rows, "data/aprovados_site.csv + funil"


def _num_playlist(row):
    bruto = str(row.get("#", "")).strip()
    return int(bruto) if bruto.isdigit() else bruto


def check_playlist(row, fetch=fetch_http, timeout_playlist=8, timeout_canal=7):
    out = {"num": _num_playlist(row), "url": (row.get("URL") or "").strip()}
    contagens = {"toca": 0, "incerto": 0, "morto": 0, "bloqueado": 0}
    try:
        status, headers, body, _final = fetch(
            out["url"], PLAYLIST_MAX_BYTES, timeout_playlist)
    except HttpStatusError as e:
        out.update(veredito="incerta", amostra=0, contagens=contagens,
                   playlist_http=e.code, detalhe=f"playlist_http_{e.code}")
        return out
    except FetchError as e:
        out.update(veredito="incerta", amostra=0, contagens=contagens,
                   playlist_http=None, detalhe=f"playlist_{e}")
        return out
    canais = extrair_canais_https(body.decode("utf-8", "replace"))
    amostra = amostra_espacada(canais)
    estados = []
    for canal in amostra:
        classe, st, _det = probe_channel(canal, fetch=fetch, timeout=timeout_canal)
        contagens[classe] += 1
        estados.append(st)
    out.update(
        veredito=veredito(contagens, len(amostra)),
        amostra=len(amostra),
        contagens=contagens,
        canais_https=len(canais),
        playlist_http=status,
        playlist_cors=cors_ok(headers),  # informativo; não decide o veredito
        estados_amostra=estados,
    )
    if not canais:
        out["detalhe"] = "sem_canais_https"
    return out


def correr(rows, workers=24, timeout_playlist=8, timeout_canal=7,
           deadline=None, fetch=fetch_http):
    resultados = [None] * len(rows)
    feitas = 0

    def tarefa(i, row):
        if deadline is not None and time.monotonic() > deadline:
            return i, {"num": _num_playlist(row),
                       "url": (row.get("URL") or "").strip(),
                       "veredito": "incerta", "amostra": 0,
                       "contagens": {"toca": 0, "incerto": 0,
                                     "morto": 0, "bloqueado": 0},
                       "detalhe": "prazo_excedido_nao_testada"}
        return i, check_playlist(row, fetch=fetch,
                                 timeout_playlist=timeout_playlist,
                                 timeout_canal=timeout_canal)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futuros = [pool.submit(tarefa, i, r) for i, r in enumerate(rows)]
        for fut in as_completed(futuros):
            i, res = fut.result()
            resultados[i] = res
            feitas += 1
            if feitas % 100 == 0 or feitas == len(rows):
                print(f"{feitas}/{len(rows)} playlists verificadas", flush=True)
    return resultados


def montar_saida(resultados, fonte, parcial=False):
    resumo = {"total": len(resultados), "fica": 0, "arquivar": 0, "incerta": 0,
              "nao_testadas": 0,
              "canais": {"toca": 0, "incerto": 0, "morto": 0, "bloqueado": 0}}
    for r in resultados:
        resumo[r["veredito"]] += 1
        if r.get("detalhe") == "prazo_excedido_nao_testada":
            resumo["nao_testadas"] += 1
        for classe, n in r["contagens"].items():
            resumo["canais"][classe] += n
    return {
        "gerado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "fonte": fonte,
        "origem_cors": ORIGIN,
        "amostra_por_playlist": AMOSTRA,
        "parcial": parcial,
        "resumo": resumo,
        "playlists": resultados,
    }


# ---------------------------------------------------------------- dry-run
def _fetch_falso(mapa):
    """Fetcher simulado: mapa url -> (status, headers, body) ou exceção."""
    def fetch(url, max_bytes, timeout, range_header=False):
        if url not in mapa:
            raise FetchError("url_nao_simulada")
        valor = mapa[url]
        if isinstance(valor, Exception):
            raise valor
        status, headers, body = valor
        if isinstance(body, str):
            body = body.encode()
        return status, headers, body[:max_bytes], url
    return fetch


def dry_run():
    """Unit checks sem rede: classificação, CORS, funil, amostra, veredito,
    e playlists completas com fetcher simulado."""
    ok = {"Access-Control-Allow-Origin": "*"}
    origem = {"Access-Control-Allow-Origin": ORIGIN}
    sem = {}
    outro = {"Access-Control-Allow-Origin": "https://outro.example"}
    master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nvariante.m3u8\n"
    variante = "#EXTM3U\n#EXTINF:6,\nseg.ts\n"
    checks = []

    def check(nome, obtido, esperado):
        checks.append((nome, obtido == esperado, obtido, esperado))

    # CORS
    check("cors *", cors_ok(ok), True)
    check("cors origem", cors_ok(origem), True)
    check("cors ausente", cors_ok(sem), False)
    check("cors outra origem", cors_ok(outro), False)
    check("cors None", cors_ok(None), False)

    # status
    check("404 morto", classificar_status(404), "morto")
    check("410 morto", classificar_status(410), "morto")
    check("403 bloqueado", classificar_status(403), "bloqueado")
    check("451 bloqueado", classificar_status(451), "bloqueado")
    check("500 incerto", classificar_status(500), "incerto")
    check("429 incerto", classificar_status(429), "incerto")

    base = "https://cdn.example/"
    # toca: master -> variante -> segmento, tudo com CORS
    f = _fetch_falso({base + "m.m3u8": (200, ok, master),
                      base + "variante.m3u8": (200, origem, variante),
                      base + "seg.ts": (200, ok, b"\x47\x40\x11\x10" * 100)})
    check("toca HLS 2 níveis", probe_channel(base + "m.m3u8", fetch=f)[0], "toca")
    # bloqueado: segmento sem CORS
    f = _fetch_falso({base + "m.m3u8": (200, ok, master),
                      base + "variante.m3u8": (200, ok, variante),
                      base + "seg.ts": (200, sem, b"\x47" * 100)})
    check("bloqueado sem CORS no segmento",
          probe_channel(base + "m.m3u8", fetch=f), ("bloqueado", 200, "sem_cors"))
    # bloqueado: manifesto sem CORS (nem segue)
    f = _fetch_falso({base + "m.m3u8": (200, sem, master)})
    check("bloqueado sem CORS no manifesto",
          probe_channel(base + "m.m3u8", fetch=f)[0], "bloqueado")
    # morto / bloqueado / incerto por status e rede
    for nome, exc, esperado in [
            ("404", HttpStatusError(404), "morto"),
            ("403", HttpStatusError(403), "bloqueado"),
            ("503", HttpStatusError(503), "incerto"),
            ("timeout", FetchError("TimeoutError"), "incerto")]:
        f = _fetch_falso({base + "x.m3u8": exc})
        check(f"canal {nome}", probe_channel(base + "x.m3u8", fetch=f)[0], esperado)
    # variante http:// -> bloqueado sem pedir
    f = _fetch_falso({base + "m.m3u8": (200, ok, "#EXTM3U\nhttp://cdn.example/v.m3u8\n")})
    check("variante http bloqueado",
          probe_channel(base + "m.m3u8", fetch=f)[0], "bloqueado")
    # HTML 200 com CORS -> incerto; directo binário -> toca; vazio -> incerto
    f = _fetch_falso({base + "p": (200, {**ok, "Content-Type": "text/html"},
                                   "<html>geo</html>")})
    check("html incerto", probe_channel(base + "p", fetch=f)[0], "incerto")
    f = _fetch_falso({base + "a.mp3": (200, ok, b"ID3" + b"\x00" * 100)})
    check("directo toca", probe_channel(base + "a.mp3", fetch=f)[0], "toca")
    f = _fetch_falso({base + "v": (200, ok, b"")})
    check("vazio incerto", probe_channel(base + "v", fetch=f)[0], "incerto")

    # amostra determinística espaçada
    canais = [f"https://c.example/{i}" for i in range(101)]
    check("amostra 5 espaçada", amostra_espacada(canais),
          [canais[0], canais[25], canais[50], canais[75], canais[100]])
    check("amostra curta", amostra_espacada(canais[:3]), canais[:3])
    check("extrai só https sem duplicados",
          extrair_canais_https("#EXTM3U\nhttps://a/1\nhttp://a/2\nhttps://a/1\n"),
          ["https://a/1"])

    # veredito
    c = lambda t=0, i=0, m=0, b=0: {"toca": t, "incerto": i, "morto": m, "bloqueado": b}
    check("fica com 1 toca", veredito(c(t=1, m=4), 5), "fica")
    check("arquivar 5 mortos/bloqueados", veredito(c(m=3, b=2), 5), "arquivar")
    check("arquivar 3 mortos", veredito(c(m=3), 3), "arquivar")
    check("incerta amostra 2 mortos", veredito(c(m=2), 2), "incerta")
    check("incerta com incerto", veredito(c(m=4, i=1), 5), "incerta")
    check("incerta sem amostra", veredito(c(), 0), "incerta")

    # funil
    row = lambda p, e, h: {"Caminho no Repo": p, "Canais / Entradas": str(e),
                           "Streams HTTPS": str(h)}
    check("funil locales", bool(fora_do_funil(row("locales/en/x.m3u", 100, 90))), True)
    check("funil sources", bool(fora_do_funil(row("sources/x.m3u", 100, 90))), True)
    check("funil raw", bool(fora_do_funil(row("raw/x.m3u", 100, 90))), True)
    check("funil 1 canal", bool(fora_do_funil(row("playlists/x.m3u", 1, 1))), True)
    check("funil fraca", bool(fora_do_funil(row("playlists/x.m3u", 200, 10))), True)
    check("funil quase nada", bool(fora_do_funil(row("playlists/x.m3u", 50, 2))), True)
    check("funil fica", fora_do_funil(row("playlists/x.m3u", 200, 150)), "")
    check("funil fronteira 10%", fora_do_funil(row("playlists/x.m3u", 200, 20)), "")
    check("funil fronteira 100 entradas", fora_do_funil(row("playlists/x.m3u", 100, 5)), "")

    # playlist completa simulada: 3 canais mortos -> arquivar
    lista = "#EXTM3U\n" + "\n".join(f"https://m.example/{i}.m3u8" for i in range(3))
    f = _fetch_falso({"https://lista.example/x.m3u": (200, ok, lista),
                      **{f"https://m.example/{i}.m3u8": HttpStatusError(404)
                         for i in range(3)}})
    r = check_playlist({"#": "42", "URL": "https://lista.example/x.m3u"}, fetch=f)
    check("playlist arquivar", (r["num"], r["veredito"], r["contagens"]["morto"]),
          (42, "arquivar", 3))
    # playlist 404 -> incerta com detalhe (nunca arquivar sem amostra)
    f = _fetch_falso({"https://lista.example/x.m3u": HttpStatusError(404)})
    r = check_playlist({"#": "43", "URL": "https://lista.example/x.m3u"}, fetch=f)
    check("playlist 404 incerta", (r["veredito"], r["detalhe"]),
          ("incerta", "playlist_http_404"))
    # resumo
    saida = montar_saida([r], "fixture")
    check("resumo", (saida["resumo"]["total"], saida["resumo"]["incerta"]), (1, 1))

    falhas = [c for c in checks if not c[1]]
    for nome, passou, obtido, esperado in checks:
        print(f"{'PASS' if passou else 'FAIL'}  {nome}"
              + ("" if passou else f"  obtido={obtido!r} esperado={esperado!r}"))
    print(f"\ndry-run: {len(checks) - len(falhas)}/{len(checks)} checks passaram "
          "(zero rede)")
    return 1 if falhas else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dry-run", "--fixtures", action="store_true",
                    help="unit checks com respostas simuladas; zero rede")
    ap.add_argument("--raiz", type=Path, default=Path.cwd(),
                    help="raiz do repo (default: cwd)")
    ap.add_argument("--fonte", choices=("auto", "candidatas", "aprovados"),
                    default="auto")
    ap.add_argument("--saida", type=Path, default=None,
                    help="default: <raiz>/data/saude.json")
    ap.add_argument("--limite", type=int, default=0,
                    help="testar só as primeiras N (0 = todas); marca parcial")
    ap.add_argument("--workers", type=int, default=24)
    ap.add_argument("--timeout-playlist", type=float, default=8)
    ap.add_argument("--timeout-canal", type=float, default=7)
    ap.add_argument("--prazo-minutos", type=float, default=80,
                    help="após este prazo, playlists por testar ficam "
                         "incerta/prazo_excedido e o JSON é escrito na mesma")
    args = ap.parse_args(argv)

    if args.dry_run:
        return dry_run()

    rows, fonte = carregar_candidatas(args.raiz, args.fonte)
    parcial = bool(args.limite and args.limite < len(rows))
    if args.limite:
        rows = rows[:args.limite]
    print(f"fonte={fonte} playlists={len(rows)} workers={args.workers} "
          f"parcial={parcial}", flush=True)
    deadline = time.monotonic() + args.prazo_minutos * 60
    resultados = correr(rows, workers=args.workers,
                        timeout_playlist=args.timeout_playlist,
                        timeout_canal=args.timeout_canal, deadline=deadline)
    saida = montar_saida(resultados, fonte, parcial=parcial)
    destino = args.saida or (args.raiz / "data" / "saude.json")
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(saida, ensure_ascii=False, indent=1) + "\n",
                       encoding="utf-8")
    print(f"escrito {destino}: {json.dumps(saida['resumo'], ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
