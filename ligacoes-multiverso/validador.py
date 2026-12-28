"""Validação de links de convite — Ligações Multiverso.

Regras:
- Só HTTPS.
- Só domínios de plataformas conhecidas com caminho de convite reconhecível.
- Encurtadores e domínios desconhecidos: duvidoso (fila do admin), nunca
  directo e nunca rotulado spam.
- Spam confirmado é categoria separada e só para casos inequívocos:
  frases fortes de golpe/aposta junto a um link, IP como destino,
  credenciais embutidas no URL, ou domínio na lista de bloqueio do admin.
  Palavras fracas ("grátis", "urgente", "prémio" sozinhas) NÃO confirmam
  spam: vão para a fila de aprovação como duvidosos.
- O resto (sem link, vários links, http, domínio inválido) é rejeição
  simples, sem rótulo de spam.
"""
from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from urllib.parse import urlparse

# plataforma -> (domínios exactos, regex do caminho de convite)
PLATAFORMAS: dict[str, tuple[set[str], re.Pattern]] = {
    "Canva": ({"www.canva.com", "canva.com"}, re.compile(r"^/brand/join\b|^/join\b")),
    "Discord": ({"discord.gg", "discord.com", "www.discord.com"}, re.compile(r"^/(invite/)?[A-Za-z0-9-]{2,}$")),
    "Telegram": ({"t.me", "telegram.me"}, re.compile(r"^/(\+|joinchat/)[A-Za-z0-9_-]+$")),
    "WhatsApp": ({"chat.whatsapp.com"}, re.compile(r"^/[A-Za-z0-9]{10,}$")),
    "Slack": ({"join.slack.com"}, re.compile(r"^/t/")),
    "Zoom": ({"zoom.us", "www.zoom.us"}, re.compile(r"^/j/\d+")),
    "Google Meet": ({"meet.google.com"}, re.compile(r"^/[a-z]{3}-[a-z]{4}-[a-z]{3}$")),
    "Microsoft Teams": ({"teams.microsoft.com", "teams.live.com"}, re.compile(r"^/(l/meetup-join|meet)/")),
    "Spotify": ({"open.spotify.com"}, re.compile(r"^/(playlist|album|artist|show)/[A-Za-z0-9]+")),
    "YouTube": ({"youtube.com", "www.youtube.com", "youtu.be"}, re.compile(r"^/(watch|live/|@|channel/|c/)")),
    "Facebook": ({"facebook.com", "www.facebook.com", "fb.me"}, re.compile(r"^/(groups|events|share)/")),
    "Instagram": ({"instagram.com", "www.instagram.com"}, re.compile(r"^/[A-Za-z0-9_.]+/?$")),
    "GitHub": ({"github.com"}, re.compile(r"^/orgs/[^/]+/invitation")),
    "Notion": ({"notion.so", "www.notion.so"}, re.compile(r"^/invite/")),
    "Figma": ({"figma.com", "www.figma.com"}, re.compile(r"^/(file|design|board)/")),
    "Dropbox": ({"dropbox.com", "www.dropbox.com"}, re.compile(r"^/(scl/fi|s)/")),
    "Google Drive": ({"drive.google.com", "docs.google.com"}, re.compile(r"^/(file/d|drive/folders|document/d|spreadsheets/d|presentation/d)/")),
}

ENCURTADORES = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly",
    "cutt.ly", "rebrand.ly", "shorturl.at", "rb.gy", "s.id", "encurtador.dev",
    "linktr.ee", "beacons.ai", "linkin.bio", "allmylinks.com",
}

# Frases fortes: junto a um link, são golpe/spam inequívoco.
FRASES_SPAM_CONFIRMADO = re.compile(
    r"(free money|ganha dinheiro|dinheiro fácil|dinheiro facil|"
    r"bitcoin grátis|bitcoin gratis|investimento garantido|"
    r"lucro garantido|retorno garantido|viagra|empréstimo rápido|"
    r"emprestimo rapido|casino online|apostas online|"
    r"ganhou um prémio|ganhou um premio|you won|claim your prize|"
    r"trabalha de casa e ganha|renda extra garantida)",
    re.IGNORECASE,
)

# Palavras fracas: podem aparecer num convite legítimo ("aula grátis",
# "urgente: reunião"). Nunca confirmam spam — só mandam para revisão.
PALAVRAS_SUSPEITAS = re.compile(
    r"\b(grátis|gratis|clique aqui|urgente|prémio|premio|ganhou|winner|"
    r"prize|cripto|casino|apostas)\b",
    re.IGNORECASE,
)

URL_RE = re.compile(r"https?://[^\s<>\"']+", re.IGNORECASE)
IP_RE = re.compile(r"^\d{1,3}(\.\d{1,3}){3}$")


@dataclass
class Resultado:
    # "aprovado" | "duvidoso" | "rejeitado" | "spam_confirmado"
    estado: str
    plataforma: str | None
    url: str | None
    motivo: str

    @property
    def spam_confirmado(self) -> bool:
        return self.estado == "spam_confirmado"


def extrair_urls(texto: str) -> list[str]:
    return [u.rstrip(").,;:!?") for u in URL_RE.findall(texto or "")]


def normalizar(url: str) -> str:
    p = urlparse(url.strip())
    host = (p.hostname or "").lower()
    caminho = p.path.rstrip("/") or "/"
    return f"https://{host}{caminho}" + (f"?{p.query}" if p.query else "")


def impressao(url: str) -> str:
    return hashlib.sha256(normalizar(url).encode()).hexdigest()[:16]


def validar(texto: str, dominios_bloqueados: set[str] | None = None) -> Resultado:
    urls = extrair_urls(texto)
    if not urls:
        return Resultado("rejeitado", None, None, "sem link")
    if len(urls) > 1:
        return Resultado("rejeitado", None, None, "mais de um link por mensagem")

    url = urls[0]
    p = urlparse(url)
    host = (p.hostname or "").lower()
    bloqueados = {d.lower().removeprefix("www.") for d in (dominios_bloqueados or set())}

    # --- spam confirmado: só casos inequívocos ---
    if host and host.removeprefix("www.") in bloqueados:
        return Resultado("spam_confirmado", None, url, f"domínio bloqueado pelo admin: {host}")
    if p.username or p.password:
        return Resultado("spam_confirmado", None, url, "link com credenciais embutidas")
    if host and IP_RE.match(host):
        return Resultado("spam_confirmado", None, url, "destino é um endereço IP, não um domínio")
    frase = FRASES_SPAM_CONFIRMADO.search(texto)
    if frase:
        return Resultado("spam_confirmado", None, url,
                         f"frase de golpe junto ao link: «{frase.group(0)}»")

    # --- rejeição simples, sem rótulo de spam ---
    if p.scheme != "https":
        return Resultado("rejeitado", None, url, "só links https")
    if not host or "." not in host:
        return Resultado("rejeitado", None, url, "domínio inválido")

    # Palavra fraca não confirma nada: revisão humana, mesmo em plataforma
    # conhecida. Nunca chamar spam a isto.
    if PALAVRAS_SUSPEITAS.search(texto):
        return Resultado("duvidoso", None, url,
                         "texto promocional por rever (não confirmado como spam)")
    if host in ENCURTADORES:
        return Resultado("duvidoso", None, url, "encurtador/agregador — destino escondido")

    for plataforma, (dominios, padrao) in PLATAFORMAS.items():
        if host in dominios:
            if padrao.search(p.path):
                return Resultado("aprovado", plataforma, normalizar(url), "plataforma conhecida, caminho de convite")
            return Resultado("duvidoso", plataforma, url, "plataforma conhecida, caminho não reconhecido")

    return Resultado("duvidoso", None, url, f"domínio desconhecido: {host}")
