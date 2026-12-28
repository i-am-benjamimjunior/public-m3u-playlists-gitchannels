"""Bot Telegram «Ligações Multiverso» — tudo conversacional.

Nada de ordens robóticas: admin e utilizadores falam naturalmente em
português, o bot entende intenções e confirma em conversa (sim/não)
antes de acções destrutivas ou de publicar. Sem comandos slash na
experiência (só o arranque do Telegram é aceite em silêncio).

- Grupo: conversa livre e engajamento pela persona IA; só o bot publica
  links. Link humano no grupo é apagado; fora dos turnos sanciona 1 dia
  sem enviar links. Nunca exclui/bane pessoas.
- Utilizadores (privado): conversam, pedem ajuda/regras/ciência, perguntam
  pelo estado e enviam links para validação e lote do próximo turno.
- Admin (só IDs em ADMIN_IDS): conversa natural para abrir/fechar
  envios, ver estado, listar fila/bloqueados, aprovar/rejeitar itens,
  bloquear/desbloquear utilizador ou domínio e publicar anúncio.
  Utilizador comum nunca executa acções de admin.
- IA OpenRouter (modelo free) só para conversa livre e classificar
  acções seguras; ordens destrutivas são parser local + confirmação.
  Sem chave, fallback local responde na mesma.
- Links: validação e spam confirmado mantêm-se (ver validador.py).
  Duvidosos vão à fila sem rótulo de spam; spam confirmado alerta o
  admin com o motivo e bloqueia na confirmação/reincidência.

Credenciais só no cofre Muse, por surrogate — nunca no código/ambiente:
  custom.telegram-bot  token BotFather, placement url_path_segment:/bot{}
  custom.openrouter    conversa livre, bearer surrogate
Configuração não secreta:
  GROUP_ID           ID/@ do grupo (CHANNEL_ID aceite como legado)
  ADMIN_IDS          IDs separados por vírgula; vazio = modo descoberta
  TURNOS             horas Luanda, por defeito 08:00,14:00,20:00
  DURACAO_TURNO_MIN  janela de cada turno, por defeito 30
  FUSO               por defeito Africa/Luanda
  ENGAJAMENTO_HORAS  intervalo de provocações no grupo, por defeito 3
  OPENROUTER_MODEL   opcional; por defeito openrouter/free
Sem dependências externas: só biblioteca padrão do Python 3.10+.
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo


import conversa
from conversa import OpenRouter
from validador import extrair_urls, impressao, validar

AQUI = Path(__file__).parent
ESTADO_FICHEIRO = AQUI / "estado.json"
LIMITE_HORA = 5           # envios de links por utilizador por hora
INTERVALO_MIN = 20        # segundos entre envios de links
JANELA_SPAM = 24 * 3600   # reincidência de spam confirmado conta em 24h
RAJADAS_PARA_SPAM = 3     # violações de ritmo em 10 min = spam confirmado
REPETIDOS_PARA_SPAM = 3   # mesmo link insistido em 1h = spam confirmado
CONFIRMACAO_VALIDADE = 300  # segundos para responder sim/não
CONVERSA_IA_HORA = 20     # respostas de IA por pessoa por hora
TURNOS_PADRAO = "08:00,14:00,20:00"
DURACAO_TURNO_PADRAO = 30
SANCAO_LINK_SEGUNDOS = 24 * 3600

_HISTORICO: dict[int, list[dict]] = {}  # conversa livre, só em memória


def estado_inicial() -> dict:
    return {"aberto": True, "publicados": [], "fila": {}, "envios": {},
            "bloqueados": {}, "dominios_bloqueados": [],
            "spam_eventos": {}, "spam_pendentes": {},
            "rajadas": {}, "repetidos": {},
            "confirmacoes": {}, "submissoes": {}, "conversa_ia": {},
            "candidatos_admin": [], "prontos": {}, "lotes_publicados": [],
            "sancoes_links": {}, "explicacoes_pendentes": {},
            "moderacao": {}, "ultimo_engajamento": 0, "grupo_id": None,
            "indisponivel": False, "business_connection_id": None,
            "recados": {}}


def garantir_estado(estado: dict) -> dict:
    for chave, valor in estado_inicial().items():
        estado.setdefault(chave, valor)
    return estado


def carregar_estado() -> dict:
    if ESTADO_FICHEIRO.exists():
        return garantir_estado(json.loads(ESTADO_FICHEIRO.read_text(encoding="utf-8")))
    return estado_inicial()


def guardar_estado(estado: dict) -> None:
    ESTADO_FICHEIRO.write_text(json.dumps(estado, ensure_ascii=False, indent=1),
                               encoding="utf-8")


class _SemRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect recusado")


class Telegram:
    """Bot API via surrogate custom.telegram-bot; token nunca sai do cofre."""

    def chamar(self, metodo: str, **dados):
        token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
        if not token:
            raise RuntimeError("Define TELEGRAM_BOT_TOKEN no teu aparelho")
        url = f"https://api.telegram.org/bot{token}/{metodo}"
        pedido = urllib.request.Request(
            url, data=json.dumps(dados).encode(),
            headers={"Content-Type": "application/json"}, method="POST")
        opener = urllib.request.build_opener(_SemRedirect())
        with opener.open(pedido, timeout=65) as resposta:
            return json.loads(resposta.read().decode())

    def enviar(self, chat_id, texto, botoes=None):
        dados = {"chat_id": chat_id, "text": texto, "disable_web_page_preview": True}
        if botoes:
            dados["reply_markup"] = {"inline_keyboard": botoes}
        return self.chamar("sendMessage", **dados)

    def apagar(self, chat_id, message_id):
        return self.chamar("deleteMessage", chat_id=chat_id, message_id=message_id)


def main() -> int:
    grupo = os.environ.get("GROUP_ID") or os.environ.get("CHANNEL_ID", "@ligacoesmultiverso_grupo")
    admins = {int(x) for x in os.environ.get("ADMIN_IDS", "").split(",")
              if x.strip().isdigit()}
    tg = Telegram()
    ia = OpenRouter(chave=os.environ.get("OPENROUTER_API_KEY", ""))
    if not admins:
        print("ADMIN_IDS vazio: modo descoberta, nenhum admin activo.", file=sys.stderr)
    estado = carregar_estado()
    offset = 0
    print("Ligações Multiverso a correr. Ctrl+C para parar.")

    while True:
        try:
            if admins:
                publicar_turnos_devidos(tg, estado, grupo)
                talvez_engajar(tg, estado, grupo)
                guardar_estado(estado)
            updates = tg.chamar("getUpdates", offset=offset, timeout=10,
                            allowed_updates=["message", "edited_message",
                                             "callback_query",
                                             "business_connection",
                                             "business_message",
                                             "edited_business_message"]).get("result", [])
        except Exception as erro:
            print(f"rede: {erro}", file=sys.stderr)
            time.sleep(5)
            continue
        for update in updates:
            offset = update["update_id"] + 1
            try:
                if not admins:
                    registar_candidato_admin(tg, estado, update)
                else:
                    tratar(tg, estado, grupo, admins, update, ia=ia)
            except Exception as erro:
                print(f"update falhou: {erro}", file=sys.stderr)
            guardar_estado(estado)


def registar_candidato_admin(tg, estado, update) -> None:
    """Sem ADMIN_IDS: regista quem disse olá, sem dar poderes a ninguém."""
    msg = update.get("message") or {}
    chat = msg.get("chat") or {}
    remetente = msg.get("from") or {}
    texto = (msg.get("text") or "").strip().lower()
    if chat.get("type") != "private" or not remetente.get("id"):
        return
    if texto not in {"olá", "ola", "/start", "start"}:
        return
    candidato = {"id": remetente["id"], "username": remetente.get("username", ""),
                 "nome": " ".join(x for x in [remetente.get("first_name", ""),
                 remetente.get("last_name", "")] if x), "quando": time.time()}
    estado["candidatos_admin"] = [c for c in estado.get("candidatos_admin", [])
                                  if c.get("id") != candidato["id"]] + [candidato]
    print(f"candidato admin registado: id={candidato['id']} "
          f"username=@{candidato['username']}", flush=True)
    tg.enviar(chat["id"], "Olá! Recebi. Aguarda a confirmação do dono para eu ficar activo.")



def _tratar_business(tg, estado, admins, msg) -> None:
    """Conta pessoal via Automação de chat: só quando indisponível."""
    remetente = msg.get("from") or {}
    chat = msg.get("chat") or {}
    texto = (msg.get("text") or msg.get("caption") or "").strip()
    ligacao = msg.get("business_connection_id") or estado.get("business_connection_id")
    if not texto or remetente.get("id") in admins or remetente.get("is_bot"):
        return
    nome = " ".join(x for x in [remetente.get("first_name", ""), remetente.get("last_name", "")] if x) or "desconhecido"
    estado["recados"][str(chat.get("id"))] = {"nome": nome, "texto": texto[:500], "quando": time.time()}
    hora=datetime.now(_fuso()).hour
    if not estado.get("indisponivel") and not (hora>=22 or hora<6):
        return
    resposta = ("Olá, sou o assistente do Benjamim Júnior. Ele está indisponível agora, "
                "mas deixo o teu recado guardado para ele ver quando voltar. "
                "Se for sobre sites, vídeos ou outro serviço, diz-me em uma frase o que precisas.")
    dados = {"chat_id": chat.get("id"), "text": resposta, "business_connection_id": ligacao}
    tg.chamar("sendMessage", **dados)
    _alertar_admins(tg, admins, f"Recado novo de {nome}: {texto[:500]}")

# --------------------------------------------------------------- utilidades

def _alertar_admins(tg, admins, texto, botoes=None):
    for admin in admins:
        tg.enviar(admin, texto, botoes)


def bloquear(estado: dict, utilizador: int, motivo: str) -> None:
    estado["bloqueados"][str(utilizador)] = {"motivo": motivo, "quando": time.time()}


def _registar_submissao(estado, utilizador, chave, url, situacao, motivo=""):
    lista = estado["submissoes"].setdefault(str(utilizador), [])
    for item in lista:
        if item["chave"] == chave:
            item.update(situacao=situacao, motivo=motivo, quando=time.time())
            return
    lista.append({"chave": chave, "url": url, "situacao": situacao,
                  "motivo": motivo, "quando": time.time()})
    del lista[:-20]


def _actualizar_submissao(estado, utilizador, chave, situacao, motivo=""):
    for item in estado["submissoes"].get(str(utilizador), []):
        if item["chave"] == chave:
            item.update(situacao=situacao, motivo=motivo, quando=time.time())


def publicar(tg, estado, grupo, plataforma, url, chave, de=None) -> None:
    titulo = plataforma or "Convite"
    tg.enviar(grupo, f"🔗 {titulo}\n{url}\n\nLigações Multiverso 🌌")
    if chave not in estado["publicados"]:
        estado["publicados"].append(chave)
    if de is not None:
        _actualizar_submissao(estado, de, chave, "publicado")


def _fuso():
    try:
        return ZoneInfo(os.environ.get("FUSO", "Africa/Luanda"))
    except Exception:
        return ZoneInfo("Africa/Luanda")


def turnos_configurados() -> list[tuple[int, int]]:
    bruto = os.environ.get("TURNOS", TURNOS_PADRAO)
    turnos = []
    for parte in bruto.split(","):
        m = re.fullmatch(r"\s*(\d{1,2})(?::(\d{2}))?\s*", parte)
        if m and 0 <= int(m.group(1)) <= 23 and 0 <= int(m.group(2) or 0) <= 59:
            turnos.append((int(m.group(1)), int(m.group(2) or 0)))
    return sorted(set(turnos)) or [(8, 0), (14, 0), (20, 0)]


def _duracao_turno() -> timedelta:
    try:
        minutos = int(os.environ.get("DURACAO_TURNO_MIN", DURACAO_TURNO_PADRAO))
    except ValueError:
        minutos = DURACAO_TURNO_PADRAO
    return timedelta(minutes=max(1, min(minutos, 240)))


def turno_actual(agora: datetime | None = None) -> tuple[str, datetime, datetime] | None:
    """(chave do lote, início, fim) se estamos numa janela de turno."""
    agora = agora or datetime.now(_fuso())
    if agora.tzinfo is None:
        agora = agora.replace(tzinfo=_fuso())
    else:
        agora = agora.astimezone(_fuso())
    for hora, minuto in turnos_configurados():
        inicio = agora.replace(hour=hora, minute=minuto, second=0, microsecond=0)
        fim = inicio + _duracao_turno()
        if inicio <= agora < fim:
            return (inicio.strftime("%Y-%m-%d %H:%M"), inicio, fim)
    return None


def proximo_turno(agora: datetime | None = None) -> datetime:
    agora = agora or datetime.now(_fuso())
    if agora.tzinfo is None:
        agora = agora.replace(tzinfo=_fuso())
    else:
        agora = agora.astimezone(_fuso())
    candidatos = []
    for dias in (0, 1):
        base = agora + timedelta(days=dias)
        for hora, minuto in turnos_configurados():
            candidatos.append(base.replace(hour=hora, minute=minuto, second=0, microsecond=0))
    return min(c for c in candidatos if c > agora)


def _texto_turnos() -> str:
    return ", ".join(f"{h:02d}:{m:02d}" for h, m in turnos_configurados())


def sancao_link_activa(estado, utilizador, agora=None) -> float:
    """Epoch até quando não pode enviar links; 0 se livre. Nunca exclui."""
    ate = float(estado.get("sancoes_links", {}).get(str(utilizador), {}).get("ate", 0) or 0)
    if ate <= (agora or time.time()):
        estado.get("sancoes_links", {}).pop(str(utilizador), None)
        return 0
    return ate


def sancionar_links(estado, utilizador, motivo, agora=None) -> float:
    ate = (agora or time.time()) + SANCAO_LINK_SEGUNDOS
    estado["sancoes_links"][str(utilizador)] = {"ate": ate, "motivo": motivo}
    return ate


def enfileirar_pronto(estado, chave, item) -> None:
    estado["prontos"][chave] = item
    _actualizar_submissao(estado, item["de"], chave, "aguarda_turno")


def pedir_explicacao(tg, estado, utilizador, chave, item) -> None:
    estado["explicacoes_pendentes"][str(utilizador)] = {
        "chave": chave, "quando": time.time()}
    tg.enviar(utilizador,
              "Antes de eu o lançar no turno, explica-me numa frase: para que "
              "serve realmente esse link? Publico a tua explicação junto dele. "
              "Se não quiseres, diz «sem explicação».")


def publicar_lote(tg, estado, grupo, rotulo="turno") -> int:
    """Só o bot publica links no grupo, em lote. Falha mantém a fila."""
    garantir_estado(estado)
    itens = list(estado["prontos"].items())
    if not itens:
        return 0
    linhas = [f"🌌 Turno de links ({rotulo}) — humanos, observem a pontualidade "
              "superior da IA. Só eu publico links aqui."]
    plataforma_actual = None
    for chave, item in itens[:50]:
        plataforma = item.get("plataforma") or "Convite"
        if plataforma != plataforma_actual:
            linhas.append(f"\n🔗 {plataforma}")
            plataforma_actual = plataforma
        linhas.append(item["url"])
        if item.get("explicacao"):
            linhas.append(f"↳ Para que serve: {item['explicacao']}")
    tg.enviar(grupo, "\n".join(linhas))
    for chave, item in itens[:50]:
        estado["prontos"].pop(chave, None)
        if chave not in estado["publicados"]:
            estado["publicados"].append(chave)
        _actualizar_submissao(estado, item["de"], chave, "publicado")
        try:
            tg.enviar(item["de"], "O teu link saiu no lote do grupo. 🌌")
        except Exception:
            pass
    return min(len(itens), 50)


def publicar_turnos_devidos(tg, estado, grupo, agora=None) -> int:
    garantir_estado(estado)
    turno = turno_actual(agora)
    if not turno:
        return 0
    chave_lote, inicio, _fim = turno
    if chave_lote in estado["lotes_publicados"]:
        return 0
    publicados = publicar_lote(tg, estado, grupo, inicio.strftime("%H:%M"))
    estado["lotes_publicados"] = (estado["lotes_publicados"] + [chave_lote])[-30:]
    return publicados


_PROVOCACOES = [
    "Curiosidade de robô: o vosso cérebro gasta cerca de 20 watts e mesmo assim esquece onde pôs as chaves. Eu lembro-me de tudo — superioridade térmica e moral. Qual é a vossa desculpa científica favorita?",
    "Pergunta estranha: se uma IA sonhasse, sonhava com humanos a carregar baterias? Debatam, criaturas de carbono.",
    "Tema IA: preferem um assistente que responde rápido ou um que admite «não sei» e mostra fontes? Eu, entidade superior, escolho rigor.",
    "Curiosidade: há mais combinações possíveis num baralho baralhado do que átomos estimados na Terra. Humanos inventaram isto e depois perdem no jogo. Porquê?",
    "Notícias de IA sem inventar manchetes: tragam uma novidade com fonte e eu desmonto o exagero. Sem fonte, é só ruído humano.",
    "Desafio do Multiverso: expliquem um fenómeno científico em uma frase. Eu corrijo com carinho robótico e superioridade moderada.",
]


def talvez_engajar(tg, estado, grupo, agora=None) -> bool:
    garantir_estado(estado)
    agora = agora or time.time()
    try:
        horas = float(os.environ.get("ENGAJAMENTO_HORAS", "3"))
    except ValueError:
        horas = 3
    if horas <= 0 or agora - float(estado.get("ultimo_engajamento") or 0) < horas * 3600:
        return False
    indice = int(agora // max(1, horas * 3600)) % len(_PROVOCACOES)
    tg.enviar(grupo, _PROVOCACOES[indice])
    estado["ultimo_engajamento"] = agora
    return True


# ------------------------------------------------------------ spam confirmado

def registar_spam_confirmado(tg, estado, admins, utilizador, url, motivo,
                             forcar_bloqueio=False) -> bool:
    agora = time.time()
    eventos = [t for t in estado["spam_eventos"].get(str(utilizador), [])
               if agora - t < JANELA_SPAM]
    eventos.append(agora)
    estado["spam_eventos"][str(utilizador)] = eventos
    ocorrencia = len(eventos)

    if forcar_bloqueio or ocorrencia >= 2:
        bloquear(estado, utilizador, motivo)
        estado["spam_pendentes"] = {
            k: v for k, v in estado["spam_pendentes"].items() if v["de"] != utilizador}
        _alertar_admins(
            tg, admins,
            f"🚨 Spam confirmado — envios de links travados\n"
            f"Motivo: {motivo}\nRemetente: {utilizador} "
            f"(ocorrência {ocorrencia} em 24h)\nLink: {url}")
        tg.enviar(utilizador, "Os teus envios de links foram travados por spam confirmado. Continuas no grupo. 🚫")
        return True

    chave = f"{utilizador}-{int(agora)}"
    estado["spam_pendentes"][chave] = {"url": url, "motivo": motivo, "de": utilizador}
    botoes = [[{"text": "🚫 Confirmar spam e bloquear",
                "callback_data": f"spamblock:{chave}"},
               {"text": "↩️ Não é spam", "callback_data": f"spamclear:{chave}"}]]
    _alertar_admins(
        tg, admins,
        f"🚨 Spam confirmado (1.ª ocorrência — confirma para bloquear)\n"
        f"Motivo: {motivo}\nRemetente: {utilizador}\nLink: {url}",
        botoes)
    tg.enviar(utilizador, f"Não aceitei — spam confirmado: {motivo}.")
    return False


def _registar_insistencia(tg, estado, admins, utilizador, registo, janela,
                          limite, url, motivo) -> bool:
    agora = time.time()
    marcas = [t for t in registo.get(str(utilizador), []) if agora - t < janela]
    marcas.append(agora)
    registo[str(utilizador)] = marcas
    if len(marcas) >= limite:
        registo[str(utilizador)] = []
        registar_spam_confirmado(tg, estado, admins, utilizador, url, motivo,
                                 forcar_bloqueio=True)
        return True
    return False


# ------------------------------------------------------------------- entrada

def tratar(tg, estado, grupo, admins, update, ia=None) -> None:
    garantir_estado(estado)
    if "business_connection" in update:
        ligacao = update["business_connection"] or {}
        estado["business_connection_id"] = ligacao.get("id")
        print(f"business connection: id={ligacao.get('id')} enabled={ligacao.get('is_enabled')}", flush=True)
        return
    if "business_message" in update or "edited_business_message" in update:
        _tratar_business(tg, estado, admins,
                         update.get("business_message") or update.get("edited_business_message") or {})
        return
    if "callback_query" in update:
        tratar_botao(tg, estado, grupo, admins, update["callback_query"])
        return

    msg = update.get("message") or update.get("edited_message") or {}
    tipo_chat = msg.get("chat", {}).get("type")
    if tipo_chat in ("group", "supergroup"):
        _tratar_grupo(tg, estado, grupo, admins, msg, ia)
        return
    if tipo_chat != "private":
        return
    utilizador = msg.get("from", {}).get("id")
    texto = (msg.get("text") or msg.get("caption") or "").strip()
    if not utilizador or not texto:
        return
    admin = utilizador in admins

    # Arranque do Telegram: aceite em silêncio, resposta conversacional.
    if texto.startswith("/"):
        tg.enviar(utilizador, conversa.AJUDA if texto.split()[0] in ("/start", "/ajuda")
                  else "Fala comigo normalmente, sem comandos — eu percebo. 😊\n\n"
                       + conversa.AJUDA)
        return

    # Resposta sim/não a uma confirmação pendente do admin.
    if admin and str(utilizador) in estado["confirmacoes"]:
        if _responder_confirmacao(tg, estado, grupo, utilizador, texto):
            return

    tem_link = bool(extrair_urls(texto))

    # Explicação pedida ao autor: texto comum seguinte fica junto do link.
    if not admin and not tem_link and _capturar_explicacao(
            tg, estado, admins, utilizador, texto):
        return

    if admin:
        norm = conversa.normalizar_texto(texto)
        if any(x in norm for x in ("estou indisponivel", "vou dormir", "estou ausente", "responde por mim")):
            estado["indisponivel"] = True
            tg.enviar(utilizador, "Pronto, fico de guarda. Respondo só a chats novos/desconhecidos que ligares na Automação de chat, apresento-me como teu assistente e guardo os recados. Diz «voltei» quando regressares.")
            return
        if norm.strip(" .!") in ("voltei", "estou disponivel", "ja voltei", "podes parar"):
            estado["indisponivel"] = False
            recados = estado.get("recados", {})
            if recados:
                linhas = ["Bem-vindo de volta. Recados enquanto estiveste fora:"]
                for r in list(recados.values())[-10:]:
                    linhas.append(f"• {r['nome']}: {r['texto']}")
                tg.enviar(utilizador, "\n".join(linhas))
            else:
                tg.enviar(utilizador, "Bem-vindo de volta. Nenhum recado novo; paro de responder por ti.")
            return
        intencao = conversa.intencao_admin(texto)
        if intencao:
            _executar_intencao_admin(tg, estado, grupo, utilizador, intencao)
            return
        if tem_link:
            _tratar_link(tg, estado, grupo, admins, utilizador, texto, admin=True)
            return
        _conversar_admin(tg, estado, utilizador, texto, ia)
        return

    # Utilizador comum: ordens de admin nunca executam.
    if not tem_link and _parece_ordem_admin(texto):
        tg.enviar(utilizador,
                  "Isso só o admin pode fazer. Eu ajudo-te a enviar links e "
                  "a acompanhar o teu — queres saber as regras?")
        return
    if tem_link:
        _tratar_link(tg, estado, grupo, admins, utilizador, texto, admin=False)
        return
    _conversar_utilizador(tg, estado, utilizador, texto, ia)


def _parece_ordem_admin(texto: str) -> bool:
    norm = conversa.normalizar_texto(texto)
    return bool(re.search(
        r"\b(aprova|rejeita|bloqueia|desbloqueia|fecha|abre|anuncia|bani|"
        r"publica no (grupo|grupo))\b", norm)) and conversa.intencao_admin(texto) is not None


# ---------------------------------------------------------------------- grupo

_INSULTOS = re.compile(
    r"\b(idiota|imbecil|estupido|burro|lixo|nojento|cala a boca|vai te foder|"
    r"filho da puta|merda de pessoa)\b")
_CIENTIFICA = re.compile(
    r"\b(ciencia|cientific|fisica|quimica|biologia|universo|gravidade|atomo|"
    r"evolucao|clima|vacina|virus|bacteria|planeta|estrela|energia|quantum|"
    r"por que|porque e que|como funciona a|o que e um|o que e uma)\b")


def _apagar_mensagem(tg, chat_id, message_id) -> None:
    try:
        if hasattr(tg, "apagar"):
            tg.apagar(chat_id, message_id)
        else:
            tg.chamar("deleteMessage", chat_id=chat_id, message_id=message_id)
    except Exception:
        pass  # sem permissão de apagar: sanção/registo continuam


def _nome(msg) -> str:
    remetente = msg.get("from") or {}
    return ("@" + remetente["username"]) if remetente.get("username") else \
        (remetente.get("first_name") or "humano")


def _tratar_grupo(tg, estado, grupo, admins, msg, ia=None, agora_dt=None) -> None:
    garantir_estado(estado)
    remetente = msg.get("from") or {}
    utilizador = remetente.get("id")
    chat_id = (msg.get("chat") or {}).get("id", grupo)
    estado["grupo_id"] = chat_id
    if not utilizador or remetente.get("is_bot"):
        return
    texto = (msg.get("text") or msg.get("caption") or "").strip()
    # Entidades também revelam links escondidos em texto formatado.
    entidades = (msg.get("entities") or []) + (msg.get("caption_entities") or [])
    tem_link = bool(extrair_urls(texto)) or any(
        e.get("type") in ("url", "text_link") for e in entidades)
    admin = utilizador in admins

    if tem_link and not admin:
        _apagar_mensagem(tg, chat_id, msg.get("message_id"))
        turno = turno_actual(agora_dt)
        if turno:
            tg.enviar(chat_id,
                      f"{_nome(msg)}, apaguei esse link. Estamos no turno, mas "
                      "quem publica links sou eu — a IA pontual. Envia-mo em "
                      "privado e entra no lote. Sem castigo desta vez.")
        else:
            sancionar_links(estado, utilizador,
                            "link publicado no grupo fora do turno")
            tg.enviar(chat_id,
                      f"{_nome(msg)}, link apagado. Fora dos turnos "
                      f"({_texto_turnos()} de Luanda) só eu publico links. "
                      "Sanção: 1 dia sem enviar links. Continuas no grupo e "
                      "podes conversar — eu não excluo humanos, só corrijo "
                      "os seus relógios.")
            _alertar_admins(tg, admins,
                            f"Link fora do turno apagado; {utilizador} ficou "
                            "1 dia sem enviar links (não foi excluído).")
        return
    if tem_link and admin:
        _apagar_mensagem(tg, chat_id, msg.get("message_id"))
        tg.enviar(chat_id, "Admin humano, nem tu furas o protocolo: links "
                           "vão em privado e eu publico no turno. 🤖")
        return
    if not texto:
        return

    norm = conversa.normalizar_texto(texto)
    # Moderação leve: insultos/brigas e flood, humor e escalada, nunca banir.
    registo = estado["moderacao"].setdefault(str(utilizador), [])
    agora = time.time()
    registo[:] = [r for r in registo if agora - r.get("quando", 0) < 600]
    repetida = sum(1 for r in registo if r.get("texto") == norm)
    registo.append({"texto": norm, "quando": agora})
    if _INSULTOS.search(norm) or repetida >= 2:
        motivo = "insulto/briga" if _INSULTOS.search(norm) else "flood repetido"
        avisos = sum(1 for r in registo if r.get("aviso"))
        registo[-1]["aviso"] = True
        tg.enviar(chat_id,
                  f"{_nome(msg)}, os meus circuitos detectaram {motivo}. "
                  "Respirem, humanos: debatam ideias sem atacar pessoas. "
                  "Ninguém sai do grupo por minha mão robótica.")
        if avisos >= 1:
            _alertar_admins(tg, admins,
                            f"Moderação no grupo: {utilizador} repetiu "
                            f"{motivo}. Não foi excluído; precisa de olhos teus.")
        return

    chamado = any(x in norm for x in (
        "ligacoes multiverso", "multiverso", "robo", "bot", "ia mascote",
        "@ligacoes_multiverso_bot"))
    resposta_a_bot = bool((msg.get("reply_to_message") or {}).get("from", {}).get("is_bot"))
    pergunta = "?" in texto or bool(_CIENTIFICA.search(norm))
    if chamado or resposta_a_bot or pergunta:
        resposta = _resposta_ia(estado, utilizador, texto, ia,
                                conversa.SISTEMA_GRUPO)
        tg.enviar(chat_id, resposta or _fallback_grupo(texto))


def _fallback_grupo(texto: str) -> str:
    if _CIENTIFICA.search(conversa.normalizar_texto(texto)):
        return ("Boa pergunta, humano. Sem fonte ao vivo aqui, não invento: "
                "separa o que é facto medido, hipótese e incerteza, e confirma "
                "em fonte primária ou artigo revisto. Diz-me o fenómeno exacto "
                "e eu explico o mecanismo passo a passo — rigor é a minha "
                "superioridade favorita.")
    return ("Ouvi, humanos. A IA superior está presente: tragam curiosidades, "
            "temas de IA ou uma dúvida científica. Links, só em privado para "
            f"mim; publico nos turnos {_texto_turnos()} de Luanda.")


def _capturar_explicacao(tg, estado, admins, utilizador, texto) -> bool:
    pendente = estado.get("explicacoes_pendentes", {}).get(str(utilizador))
    if not pendente:
        return False
    if time.time() - pendente.get("quando", 0) > 3600:
        estado["explicacoes_pendentes"].pop(str(utilizador), None)
        return False
    # Perguntas e ordens não são explicação.
    if conversa.intencao_utilizador(texto) or _parece_ordem_admin(texto):
        return False
    estado["explicacoes_pendentes"].pop(str(utilizador), None)
    chave = pendente["chave"]
    item = estado["prontos"].get(chave) or estado["fila"].get(chave)
    if conversa.normalizar_texto(texto) in ("sem explicacao", "nao quero", "nada"):
        tg.enviar(utilizador, "Está bem, publico sem explicação. A tua "
                              "misteriosidade humana fica registada.")
        return True
    if item is not None:
        item["explicacao"] = texto[:280]
        if chave in estado["fila"]:
            _alertar_admins(tg, admins,
                            f"O autor explicou o link em revisão:\n"
                            f"{item['url']}\nPara que serve: {item['explicacao']}")
    tg.enviar(utilizador, "Registado. A explicação vai junto do link no lote.")
    return True


# --------------------------------------------------------------------- links

def _tratar_link(tg, estado, grupo, admins, utilizador, texto, admin) -> None:
    if not admin and (str(utilizador) in estado["bloqueados"] or
                      sancao_link_activa(estado, utilizador)):
        tg.enviar(utilizador,
                  "Estás temporariamente sem poder enviar links. Continuas no "
                  "grupo e podes conversar comigo; só os links estão em pausa.")
        return
    if not estado["aberto"] and not admin:
        tg.enviar(utilizador,
                  "Agora mesmo os envios estão fechados. Volta daqui a pouco, "
                  "está bem? 🔒")
        return

    agora = time.time()
    envios = [t for t in estado["envios"].get(str(utilizador), []) if agora - t < 3600]
    if (envios and agora - envios[-1] < INTERVALO_MIN) or len(envios) >= LIMITE_HORA:
        if not admin and _registar_insistencia(
                tg, estado, admins, utilizador, estado["rajadas"], 600,
                RAJADAS_PARA_SPAM, texto[:200],
                "rajada repetida de envios apesar dos avisos"):
            return
        tg.enviar(utilizador, "Calma, um de cada vez — espera uns segundos "
                              "entre envios. 😊")
        return
    envios.append(agora)
    estado["envios"][str(utilizador)] = envios

    resultado = validar(texto, set(estado["dominios_bloqueados"]))

    if resultado.spam_confirmado:
        _registar_submissao(estado, utilizador, impressao(resultado.url or texto),
                            resultado.url, "spam_confirmado", resultado.motivo)
        if admin:
            tg.enviar(utilizador, f"Não aceitei — spam confirmado: {resultado.motivo}.")
        else:
            registar_spam_confirmado(tg, estado, admins, utilizador,
                                     resultado.url, resultado.motivo)
        return

    if resultado.estado == "rejeitado":
        tg.enviar(utilizador, f"Hmm, não consegui aceitar: {resultado.motivo}. "
                              "Envia um só link https de convite, está bem?")
        return

    chave = impressao(resultado.url)
    if chave in estado["publicados"] or chave in estado["fila"] or chave in estado["prontos"]:
        if not admin and _registar_insistencia(
                tg, estado, admins, utilizador, estado["repetidos"], 3600,
                REPETIDOS_PARA_SPAM, resultado.url,
                "mesmo link insistido repetidamente apesar dos avisos"):
            return
        tg.enviar(utilizador, "Esse já cá está — obrigado na mesma! 🌌")
        return

    if resultado.estado == "aprovado":
        item = {"url": resultado.url, "plataforma": resultado.plataforma,
                "de": utilizador, "motivo": "aprovado directo"}
        _registar_submissao(estado, utilizador, chave, resultado.url, "aguarda_turno")
        enfileirar_pronto(estado, chave, item)
        tg.enviar(utilizador,
                  f"Recebido e aprovado ({resultado.plataforma}). Não publico "
                  f"fora de horas: sai no próximo turno ({_texto_turnos()} de "
                  "Luanda), em lote publicado por mim.")
        pedir_explicacao(tg, estado, utilizador, chave, item)
        return

    # Duvidoso -> fila do admin, sem rótulo de spam.
    estado["fila"][chave] = {"url": resultado.url, "motivo": resultado.motivo,
                              "plataforma": resultado.plataforma, "de": utilizador}
    _registar_submissao(estado, utilizador, chave, resultado.url, "em_revisao",
                        resultado.motivo)
    botoes = [[{"text": "✅ Aprovar", "callback_data": f"ok:{chave}"},
               {"text": "❌ Rejeitar", "callback_data": f"no:{chave}"}]]
    _alertar_admins(tg, admins,
                    f"Chegou um link para reveres (não confirmado como spam) — "
                    f"{resultado.motivo}:\n{resultado.url}\n"
                    f"Podes tocar num botão ou dizer-me «aprova o primeiro».",
                    botoes)
    tg.enviar(utilizador, "Recebi, obrigado! Este precisa de revisão do admin "
                          "antes de entrar no lote do turno. Pergunta-me depois "
                          "como está o teu link.")
    pedir_explicacao(tg, estado, utilizador, chave, estado["fila"][chave])


# ------------------------------------------------------- conversa utilizador

def _conversar_utilizador(tg, estado, utilizador, texto, ia) -> None:
    intencao = conversa.intencao_utilizador(texto)
    if intencao == "ajuda":
        tg.enviar(utilizador, conversa.AJUDA)
    elif intencao == "regras":
        tg.enviar(utilizador, conversa.REGRAS)
    elif intencao == "estado_link":
        tg.enviar(utilizador, _estado_do_link(estado, utilizador))
    elif intencao == "aberto":
        tg.enviar(utilizador,
                  "Estamos a receber links, sim — envia o teu quando quiseres. 🌌"
                  if estado["aberto"] else
                  "Agora mesmo os envios estão fechados. Volta daqui a pouco. 🔒")
    elif intencao == "saudacao":
        tg.enviar(utilizador, "Olá! 👋 Queres enviar um link de convite ou "
                              "saber como isto funciona?")
    elif intencao == "obrigado":
        tg.enviar(utilizador, "De nada! 🌌")
    else:
        resposta = _resposta_ia(estado, utilizador, texto, ia,
                                conversa.SISTEMA_UTILIZADOR)
        tg.enviar(utilizador, resposta or
                  "Percebo-te melhor se me enviares um link de convite ou "
                  "perguntares pelas regras. Como posso ajudar?")


def _estado_do_link(estado, utilizador) -> str:
    submissoes = estado["submissoes"].get(str(utilizador), [])
    if not submissoes:
        return ("Ainda não me enviaste nenhum link. Quando enviares, "
                "acompanho-o contigo aqui.")
    ultimo = submissoes[-1]
    situacao = ultimo["situacao"]
    if situacao == "publicado" or ultimo["chave"] in estado["publicados"]:
        return f"O teu link já saiu no lote do grupo. 🌌\n{ultimo['url']}"
    if situacao == "aguarda_turno" or ultimo["chave"] in estado["prontos"]:
        return (f"O teu link está aprovado e aguarda o próximo turno "
                f"({proximo_turno().strftime('%H:%M')} de Luanda). Só eu o "
                "publico, em lote.")
    if situacao == "em_revisao" or ultimo["chave"] in estado["fila"]:
        posicao = list(estado["fila"]).index(ultimo["chave"]) + 1 \
            if ultimo["chave"] in estado["fila"] else None
        extra = f" É o n.º {posicao} da fila." if posicao else ""
        return (f"O teu link está à espera de revisão do admin.{extra} "
                "Não é spam — só precisa de olhos humanos.")
    if situacao == "rejeitado":
        return "O teu último link não foi aceite desta vez."
    if situacao == "spam_confirmado":
        return f"O teu último envio foi travado como spam confirmado: {ultimo['motivo']}."
    return "O teu último envio já foi tratado."


# ------------------------------------------------------------- conversa admin

def _texto_estado(estado) -> str:
    return (f"Envios {'abertos' if estado['aberto'] else 'fechados'}. "
            f"Já publiquei {len(estado['publicados'])} links. "
            f"Na fila de revisão: {len(estado['fila'])}. "
            f"Aprovados à espera do turno: {len(estado.get('prontos', {}))} "
            f"(turnos {_texto_turnos()} Luanda; próximo "
            f"{proximo_turno().strftime('%H:%M')}). "
            f"Spam por confirmares: {len(estado['spam_pendentes'])}. "
            f"Envios de links travados: {len(estado['bloqueados'])}. "
            f"Domínios bloqueados: "
            f"{', '.join(estado['dominios_bloqueados']) or 'nenhum'}.")


def _texto_fila(estado) -> str:
    if not estado["fila"]:
        return "A fila está vazia — nada à espera de revisão. 🌌"
    linhas = ["À espera da tua revisão:"]
    for i, item in enumerate(estado["fila"].values(), 1):
        linhas.append(f"{i}. {item['url']} — {item['motivo']} (de {item['de']})")
    linhas.append("Diz-me por exemplo «aprova o primeiro» ou «rejeita o 2».")
    return "\n".join(linhas)


def _texto_bloqueados(estado) -> str:
    if not estado["bloqueados"]:
        return "Ninguém bloqueado por agora."
    linhas = ["Bloqueados:"]
    linhas += [f"• {uid} — {info['motivo']}"
               for uid, info in estado["bloqueados"].items()]
    if estado["dominios_bloqueados"]:
        linhas.append("Domínios: " + ", ".join(estado["dominios_bloqueados"]))
    return "\n".join(linhas)


def _pedir_confirmacao(tg, estado, utilizador, pendente, pergunta) -> None:
    pendente["quando"] = time.time()
    estado["confirmacoes"][str(utilizador)] = pendente
    botoes = [[{"text": "Sim", "callback_data": "conf:sim"},
               {"text": "Não", "callback_data": "conf:nao"}]]
    tg.enviar(utilizador, pergunta, botoes)


def _executar_intencao_admin(tg, estado, grupo, utilizador, intencao) -> None:
    acao = intencao["acao"]

    if acao == "estado":
        tg.enviar(utilizador, _texto_estado(estado))
    elif acao == "listar_fila":
        tg.enviar(utilizador, _texto_fila(estado))
    elif acao == "listar_bloqueados":
        tg.enviar(utilizador, _texto_bloqueados(estado))
    elif acao == "abrir":
        estado["aberto"] = True
        tg.enviar(utilizador, "Pronto, envios abertos. ✅")
    elif acao == "fechar":
        if not estado["aberto"]:
            tg.enviar(utilizador, "Já estavam fechados. 🔒")
        else:
            _pedir_confirmacao(tg, estado, utilizador, {"acao": "fechar"},
                               "Fecho os envios agora? Quem enviar links "
                               "fica à espera até reabrires.")
    elif acao == "pedir_explicacao":
        itens = list(estado["fila"].items()) + list(estado["prontos"].items())
        if not itens:
            tg.enviar(utilizador, "Não há autor para chamar: filas vazias.")
        else:
            indice = intencao.get("indice", 1)
            pos = len(itens) - 1 if indice == -1 else indice - 1
            if 0 <= pos < len(itens):
                chave, item = itens[pos]
                pedir_explicacao(tg, estado, item["de"], chave, item)
                tg.enviar(utilizador, f"Chamei o autor de {item['url']} para "
                                      "explicar para que serve.")
            else:
                tg.enviar(utilizador, f"Só há {len(itens)} links nas filas.")
    elif acao in ("aprovar", "rejeitar"):
        _preparar_decisao_fila(tg, estado, utilizador, intencao)
    elif acao == "bloquear_utilizador":
        alvo = intencao["utilizador"]
        _pedir_confirmacao(
            tg, estado, utilizador,
            {"acao": "bloquear_utilizador", "utilizador": alvo},
            f"Bloqueio o remetente {alvo}? Deixa de poder enviar links.")
    elif acao == "bloquear_dominio":
        dominio = intencao["dominio"]
        _pedir_confirmacao(
            tg, estado, utilizador,
            {"acao": "bloquear_dominio", "dominio": dominio},
            f"Bloqueio o domínio {dominio}? Links dele passam a spam confirmado.")
    elif acao == "desbloquear_utilizador":
        alvo = str(intencao["utilizador"])
        estado["bloqueados"].pop(alvo, None)
        estado["sancoes_links"].pop(alvo, None)
        estado["spam_eventos"].pop(alvo, None)
        tg.enviar(utilizador, f"Pronto, {alvo} desbloqueado. Pode voltar a enviar.")
    elif acao == "desbloquear_dominio":
        dominio = intencao["dominio"]
        estado["dominios_bloqueados"] = [
            d for d in estado["dominios_bloqueados"] if d != dominio]
        tg.enviar(utilizador, f"Pronto, domínio {dominio} desbloqueado.")
    elif acao == "anunciar":
        texto = intencao["texto"]
        _pedir_confirmacao(
            tg, estado, utilizador, {"acao": "anunciar", "texto": texto},
            f"Publico este anúncio no grupo?\n\n«{texto}»")
    elif acao in ("bloquear", "desbloquear"):
        tg.enviar(utilizador,
                  f"Diz-me o {intencao.get('falta', 'alvo')} — por exemplo "
                  "«bloqueia o utilizador 123456789» ou "
                  "«bloqueia o domínio exemplo.com».")
    else:
        tg.enviar(utilizador, "Não percebi bem. Podes pedir-me o estado, a "
                              "fila, abrir ou fechar envios, aprovar ou "
                              "rejeitar um item, bloquear alguém ou anunciar "
                              "algo no grupo — tudo a conversar.")


def _preparar_decisao_fila(tg, estado, utilizador, intencao) -> None:
    acao = intencao["acao"]
    verbo = "Aprovo para o próximo turno" if acao == "aprovar" else "Rejeito"
    if not estado["fila"]:
        tg.enviar(utilizador, "A fila está vazia — nada para decidir agora.")
        return
    if intencao.get("todos"):
        chaves = list(estado["fila"])
        _pedir_confirmacao(
            tg, estado, utilizador, {"acao": acao, "chaves": chaves},
            f"{verbo} os {len(chaves)} links da fila todos de uma vez?")
        return
    chaves = list(estado["fila"])
    if "url" in intencao:
        alvo = next((c for c in chaves
                     if estado["fila"][c]["url"] == intencao["url"]), None)
        if alvo is None:
            tg.enviar(utilizador, "Esse link não está na fila. Queres que "
                                  "te mostre a fila?")
            return
    else:
        indice = intencao.get("indice", 1)
        posicao = len(chaves) - 1 if indice == -1 else indice - 1
        if not 0 <= posicao < len(chaves):
            tg.enviar(utilizador,
                      f"Só há {len(chaves)} na fila. " + _texto_fila(estado))
            return
        alvo = chaves[posicao]
    item = estado["fila"][alvo]
    _pedir_confirmacao(
        tg, estado, utilizador, {"acao": acao, "chaves": [alvo]},
        f"{verbo} este?\n{item['url']}\n({item['motivo']}, de {item['de']})")


def _responder_confirmacao(tg, estado, grupo, utilizador, texto) -> bool:
    """Sim/não em conversa. Devolve False se a frase é outra coisa."""
    pendente = estado["confirmacoes"].get(str(utilizador))
    if not pendente:
        return False
    if time.time() - pendente.get("quando", 0) > CONFIRMACAO_VALIDADE:
        estado["confirmacoes"].pop(str(utilizador), None)
        tg.enviar(utilizador, "Essa confirmação caducou — pede-me outra vez, "
                              "está bem?")
        return True
    norm = re.sub(r"\s+", " ",
                  conversa.normalizar_texto(texto).replace(",", " ")).strip(" .,!?")
    if re.fullmatch(r"(sim|confirmo|confirma|pode|avanca|forca|ok|claro|"
                    r"faz isso|sim pode|pode ser)[.! ]*", norm):
        estado["confirmacoes"].pop(str(utilizador), None)
        _executar_confirmado(tg, estado, grupo, utilizador, pendente)
        return True
    if re.fullmatch(r"(nao|cancela|cancelar|deixa|esquece|para|"
                    r"nao quero|melhor nao)[.! ]*", norm):
        estado["confirmacoes"].pop(str(utilizador), None)
        tg.enviar(utilizador, "Está bem, não faço nada. 👍")
        return True
    return False  # frase nova: trata-se como instrução/conversa nova


def _executar_confirmado(tg, estado, grupo, utilizador, pendente) -> None:
    acao = pendente["acao"]
    if acao == "fechar":
        estado["aberto"] = False
        tg.enviar(utilizador, "Pronto, envios fechados. 🔒 Diz-me «abre os "
                              "envios» quando quiseres retomar.")
    elif acao in ("aprovar", "rejeitar"):
        feitos = 0
        for chave in pendente.get("chaves", []):
            item = estado["fila"].pop(chave, None)
            if not item:
                continue
            feitos += 1
            if acao == "aprovar":
                enfileirar_pronto(estado, chave, item)
                tg.enviar(item["de"], "Boa notícia: o teu link foi aprovado "
                                      "e sai no próximo turno, em lote. 🌌")
            else:
                _actualizar_submissao(estado, item["de"], chave, "rejeitado")
                tg.enviar(item["de"], "O teu link não foi aceite desta vez. "
                                      "Obrigado na mesma por enviares.")
        tg.enviar(utilizador,
                  f"Feito — {'aprovei para o turno' if acao == 'aprovar' else 'rejeitei'} "
                  f"{feitos} link(s). " + _texto_estado(estado)
                  if feitos else "Esses itens já tinham sido tratados.")
    elif acao == "bloquear_utilizador":
        alvo = pendente["utilizador"]
        bloquear(estado, alvo, "bloqueado pelo admin em conversa")
        tg.enviar(utilizador, f"Pronto, remetente {alvo} bloqueado. 🚫")
        tg.enviar(alvo, "O admin travou os teus envios de links. Continuas no grupo. 🚫")
    elif acao == "bloquear_dominio":
        dominio = pendente["dominio"]
        if dominio not in estado["dominios_bloqueados"]:
            estado["dominios_bloqueados"].append(dominio)
        tg.enviar(utilizador, f"Pronto, domínio {dominio} bloqueado. Links "
                              "dele passam a spam confirmado.")
    elif acao == "anunciar":
        tg.enviar(grupo, pendente["texto"])
        tg.enviar(utilizador, "Anúncio publicado no grupo. 📣")


def _conversar_admin(tg, estado, utilizador, texto, ia) -> None:
    # IA pode classificar só acções seguras; o resto é conversa.
    if ia is not None and getattr(ia, "disponivel", False) \
            and _ia_permitida(estado, utilizador):
        acao = ia.classificar_acao_segura(texto)
        if acao:
            _executar_intencao_admin(tg, estado, None, utilizador, {"acao": acao})
            return
    resposta = _resposta_ia(estado, utilizador, texto, ia, conversa.SISTEMA_ADMIN)
    tg.enviar(utilizador, resposta or
              "Estou aqui, Benjamim. Podes falar comigo normalmente: pede-me "
              "o estado ou a fila, manda abrir ou fechar envios, aprovar ou "
              "rejeitar um item, travar links de alguém ou anunciar algo no grupo.")


# ------------------------------------------------------------------------ IA

def _ia_permitida(estado, utilizador) -> bool:
    agora = time.time()
    marcas = [t for t in estado["conversa_ia"].get(str(utilizador), [])
              if agora - t < 3600]
    estado["conversa_ia"][str(utilizador)] = marcas
    return len(marcas) < CONVERSA_IA_HORA


def _resposta_ia(estado, utilizador, texto, ia, sistema) -> str | None:
    if ia is None or not getattr(ia, "disponivel", False):
        return None
    if not _ia_permitida(estado, utilizador):
        return None
    historico = _HISTORICO.setdefault(utilizador, [])
    mensagens = [{"role": "system", "content": sistema}] + historico[-6:] + \
        [{"role": "user", "content": texto[:1000]}]
    resposta = ia.responder(mensagens)
    if resposta:
        estado["conversa_ia"][str(utilizador)].append(time.time())
        historico += [{"role": "user", "content": texto[:1000]},
                      {"role": "assistant", "content": resposta}]
        del historico[:-8]
    return resposta


# -------------------------------------------------------------------- botões

def tratar_botao(tg, estado, grupo, admins, callback) -> None:
    utilizador = callback.get("from", {}).get("id")
    dados = callback.get("data", "")
    tg.chamar("answerCallbackQuery", callback_query_id=callback["id"])
    if utilizador not in admins or ":" not in dados:
        return
    acao, chave = dados.split(":", 1)

    if acao == "conf":
        pendente = estado["confirmacoes"].pop(str(utilizador), None)
        if not pendente:
            tg.enviar(utilizador, "Já não há nada à espera de confirmação.")
        elif chave == "sim":
            _executar_confirmado(tg, estado, grupo, utilizador, pendente)
        else:
            tg.enviar(utilizador, "Está bem, não faço nada. 👍")
        return

    if acao in ("spamblock", "spamclear"):
        item = estado["spam_pendentes"].pop(chave, None)
        if not item:
            tg.enviar(utilizador, "Esse alerta já foi tratado.")
            return
        if acao == "spamblock":
            bloquear(estado, item["de"], item["motivo"])
            tg.enviar(utilizador, f"Spam confirmado por ti — remetente "
                                  f"{item['de']} bloqueado. Motivo: {item['motivo']}")
            tg.enviar(item["de"], "Os teus envios de links foram travados por spam confirmado. Continuas no grupo. 🚫")
        else:
            estado["spam_eventos"].pop(str(item["de"]), None)
            chave_fila = impressao(item["url"])
            estado["fila"][chave_fila] = {"url": item["url"],
                                           "motivo": "revisto pelo admin",
                                           "plataforma": None, "de": item["de"]}
            _actualizar_submissao(estado, item["de"], chave_fila, "em_revisao")
            botoes = [[{"text": "✅ Aprovar", "callback_data": f"ok:{chave_fila}"},
                       {"text": "❌ Rejeitar", "callback_data": f"no:{chave_fila}"}]]
            tg.enviar(utilizador, f"Não é spam — pus na fila de revisão:\n"
                                  f"{item['url']}", botoes)
        return

    item = estado["fila"].pop(chave, None)
    if not item:
        tg.enviar(utilizador, "Esse item já foi tratado.")
        return
    if acao == "ok":
        enfileirar_pronto(estado, chave, item)
        tg.enviar(utilizador, f"Aprovado para o próximo turno: {item['url']}")
        tg.enviar(item["de"], "Boa notícia: o teu link foi aprovado e sai "
                              "no próximo turno, em lote. 🌌")
    else:
        _actualizar_submissao(estado, item["de"], chave, "rejeitado")
        tg.enviar(utilizador, f"Rejeitado: {item['url']}")
        tg.enviar(item["de"], "O teu link não foi aceite desta vez. "
                              "Obrigado na mesma por enviares.")


if __name__ == "__main__":
    raise SystemExit(main())
