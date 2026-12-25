"use strict";
const RAW = "https://raw.githubusercontent.com/i-am-benjamimjunior/public-m3u-playlists-gitchannels/main/data/";
const $ = (s) => document.querySelector(s);
const video = $("#video"), statusEl = $("#status");

let playlists = [], lusofonos = new Set(), outros = new Set();
let activeFilter = "lang", playlistShown = 60;
let channels = [], channelShown = 200, currentStream = "";
let hls = null;
let playAttempts = 0, playTimer = null;
const favs = new Set(JSON.parse(localStorage.getItem("gitchannels-favs") || "[]"));

/* ---------- Idioma (deteta o do dispositivo, sem tradução do navegador) ---------- */
const I18N = {
pt:{nav_suggestions:"Sugestões",nav_downloads:"Baixar",tab_playlists:"Playlists",kicker:"Guia de playlists públicas",kicker_lists:"listas testadas",
h1:"Escolhe uma playlist.<br>Carrega play.",
lede:"Procura no índice, abre a lista e assiste aos canais aqui mesmo. Se já tens um link M3U, cola-o e testa em segundos.",
search_ph:"Procurar playlist — nome, país, categoria ou número… (ex.: angola, desporto, 1234)",search_hint:"Não sabes o nome? Cada playlist mantém o número original (1 a 6.611) — procura só pelo número, ex.: 1234. Os números que faltam foram arquivados no Excel por não tocarem no navegador.",dl_title:"Baixar as listas",dl_sub:"No site ficam as 6.000 playlists que tocam no navegador. O Excel é o arquivo completo das 6.611 originais, incluindo as 611 arquivadas e o motivo de cada uma.",dl_excel:"Excel (.xlsx) — arquivo completo (6.611)",dl_csv:"CSV — as do site (6.000)",dl_txt:"TXT — só os links",dl_luso:"CSV — português & África",dl_generating:"A gerar o Excel…",dl_fail:"Não consegui gerar/baixar agora. Tenta o CSV ou o repositório no rodapé.",
advanced:"Pesquisa avançada",advanced_close:"Fechar pesquisa avançada",show:"Mostrar:",
f_luso:"Em português & África",f_all:"Todas as 6.000",f_fta:"Públicas / FTA / Oficiais",f_others:"Outros repositórios",f_playable:"Tocam no navegador",title_playable:"Playlists que tocam no navegador",tag_no_https:"Sem HTTPS · só VLC",tag_huge:"Muito grande",archived_title:"Playlist arquivada",archived_nohttps:"Foi retirada do site por não ter canais HTTPS — não toca no navegador. Está guardada no arquivo Excel e o link original pode abrir no VLC.",archived_huge:"Foi retirada do site por ser muito grande — abri-la aqui congelava o telemóvel. Está guardada no arquivo Excel e o link original pode abrir no VLC.",archived_dead:"Foi retirada do site porque o ficheiro já não existe (HTTP 404 na auditoria). Está registada no arquivo Excel.",archived_excel:"Baixar o arquivo Excel",not_found_title:"Nenhuma playlist com esse número",not_found_body:"Os números vão de 1 a 6.611. Os que faltam no site estão arquivados no Excel.",
advanced_note:"Dentro de uma playlist aberta, a pesquisa avançada também mostra os filtros de canais: grupo, só HTTPS e favoritos.",
paste_ph:"Ou cola aqui o link de uma playlist .m3u / .m3u8…",test_btn:"Testar e assistir",
sug_title:"Sugestões em português",sug_sub:"Listas por país do projeto iptv-org. Um clique abre os canais e começa a tocar.",
open_watch:"Abrir e assistir →",ad:"Publicidade",no_channel:"Nenhum canal selecionado",
no_channel_sub:"Escolhe uma sugestão, uma playlist ou cola um link para começar.",
quality:"Qualidade",quality_auto:"Automática",quality_auto_rec:"Automática (recomendado)",
quality_note:"A qualidade pode ser alterada quando o canal oferece várias resoluções.",
copy_channel:"Copiar link do canal",channels_title:"Canais desta playlist",
channel_ph:"Procurar um canal nesta playlist…",all_groups:"Todos os grupos",
only_https:"Só streams HTTPS (tocam no navegador)",only_favs:"Só favoritos ★",
more_channels:"Mostrar mais canais",more_playlists:"Mostrar mais playlists",
lists_hint:"listas · usa a procura no topo ou a pesquisa avançada para mudar o filtro.",
faq_title:"Porque é que alguns canais não tocam aqui?",
faq_body:"O navegador bloqueia streams HTTP em sites HTTPS, streams cujo servidor não deixa o navegador lê-los, com proteção geográfica ou que estejam offline. Nesses casos o canal pode funcionar num leitor externo como o VLC — usa o botão “Copiar link do canal”. Playlists e canais pertencem aos respetivos projetos e emissores; o Gitchannels é apenas um índice e um leitor, não aloja nem retransmite nenhum stream.",
footer1:"<strong>Gitchannels</strong> — índice de links públicos de terceiros. A inclusão de um link não garante legalidade, autorização ou disponibilidade; verifica os teus direitos na tua jurisdição e não uses estes links para aceder a conteúdo pago sem autorização.",
removal:"Titulares de direitos: pedir remoção de um link",repo_data:"Repositório e dados (CSV/TXT)",
theme_auto:"Tema: Auto",theme_light:"Tema: Claro",theme_dark:"Tema: Escuro",
title_luso:"Playlists em português & África",title_all:"Todas as playlists",
title_fta:"Playlists públicas / FTA / oficiais",title_others:"Playlists de outros repositórios",
tag_fta:"Pública/FTA",tag_community:"Comunitária",entries:"entradas",
open_btn:"Abrir e assistir",copy_btn:"Copiar link",original:"Original",copied:"Copiado",copy_prompt:"Copia o link:",
index_loaded:"Índice carregado do repositório Gitchannels.",
index_fail:"Não consegui carregar o índice. Verifica a ligação e recarrega a página — o teste de link colado continua a funcionar.",
invalid_link:"Link inválido — tem de começar por http:// ou https://",
testing:"A testar a playlist…",direct_stream:"Stream direto",tested_link:"Link testado",playlist_loaded:"Playlist carregada",
read_fail:"Não consegui ler essa playlist no navegador ({e}). O servidor dessa playlist não deixa o navegador lê-la — o link pode funcionar no VLC. Copia-o e testa lá.",
no_channels:"O link respondeu ({ms} ms) mas não contém canais M3U reconhecíveis.",
invalid_playlist:"Esse link não é uma playlist M3U válida — o servidor devolveu outra coisa (página, ficheiro binário ou stream direto sem lista). Não mostrei canais inventados. Tenta outra playlist ou copia o link para o VLC.",trying_next:"Esse canal não arrancou — a tentar o próximo canal HTTPS…",
compressed_too_large:"Essa playlist vem comprimida e é gigante (centenas de milhares de entradas) — abri-la aqui congelava o telemóvel. Copia o link com o botão abaixo do player e abre-a no VLC, ou escolhe outra playlist.",
buffering:"A carregar… em ligação lenta pode demorar. Não é erro — espera um pouco ou escolhe um canal mais leve.",press_play_file:"Este é um filme/ficheiro direto, por isso não arranca sozinho nem gasta dados sem pedires. Carrega no play quando quiseres ver.",
zap_prev:"◂ Anterior",zap_next:"Seguinte ▸",pager_prev:"◂ Anterior",pager_next:"Próximo ▸",page_info:"Página {p} de {n}",recent_title:"Vistos recentemente",recent_clear:"Limpar",sort_number:"Ordenar: número",sort_name:"Ordenar: nome A–Z",sort_channels:"Ordenar: mais canais",nav_home:"Início",nav_playlists:"Playlists",feat_playlists:"Playlists M3U/M3U8 testadas e indexadas",feat_player_t:"Leitor IPTV",feat_player:"Assiste aos canais no navegador",feat_search:"Encontra playlists e canais facilmente",feat_global_t:"Organização global",feat_global:"Por país, idioma e categoria",feat_export_t:"Exportação de listas",feat_export:"Baixa em CSV, TXT e Excel",feat_favs_t:"Favoritos",feat_favs:"Guarda os teus canais preferidos",
playlist_ok:"Playlist válida: {n} canais ({h} em HTTPS), respondeu em {ms} ms.",
no_group:"Sem grupo",unnamed:"Canal sem nome",favorite:"Favorito",
http_blocked:"Este canal é HTTP e o navegador bloqueia-o num site HTTPS. Copia o link e abre no VLC, ou escolhe um canal HTTPS.",
connecting:"A ligar ao canal…",
muted_autoplay:"A tocar sem som (o navegador bloqueou o autoplay com som) — carrega no altifalante do player.",
press_play:"Carrega no play do player para começar.",
stream_fail:"Este stream não tocou no navegador ({d}). Causas comuns: o servidor não deixa o navegador tocar, proteção geográfica, token expirado ou canal offline. Pode funcionar no VLC com o link copiado.",
watching:"A assistir: ",play_error:"Erro ao tocar este canal no navegador. Tenta outro canal ou copia o link para o VLC.",
q_single:"Este canal só oferece uma qualidade — nada para alterar.",
q_many:"Este canal oferece {n} qualidades. Em ligação fraca, escolhe uma mais baixa para não parar.",
q_fixed:"Qualidade fixa em {q}. Volta a Automática para o leitor decidir pela ligação.",
q_auto_note:"Qualidade automática: o leitor ajusta à velocidade da ligação.",
q_safari:"Neste navegador (Safari/iPhone) a qualidade é automática e não pode ser fixada manualmente."},
en:{nav_suggestions:"Suggestions",nav_downloads:"Download",tab_playlists:"Playlists",kicker:"Guide to public playlists",kicker_lists:"tested lists",
h1:"Pick a playlist.<br>Press play.",
lede:"Search the index, open a list and watch the channels right here. Already have an M3U link? Paste it and test it in seconds.",
search_ph:"Search playlists — name, country, category or number… (e.g. angola, sports, 1234)",search_hint:"Don't know the name? Every playlist keeps its original number (1 to 6,611) — search by number alone, e.g. 1234. Missing numbers were archived in the Excel file for not playing in the browser.",dl_title:"Download the lists",dl_sub:"The site keeps the 6,000 playlists that play in the browser. The Excel file is the complete archive of the original 6,611, including the 611 archived ones and why.",dl_excel:"Excel (.xlsx) — complete archive (6,611)",dl_csv:"CSV — site playlists (6,000)",dl_txt:"TXT — links only",dl_luso:"CSV — Portuguese & Africa",dl_generating:"Generating Excel…",dl_fail:"Could not generate/download now. Try the CSV or the repository in the footer.",
advanced:"Advanced search",advanced_close:"Close advanced search",show:"Show:",
f_luso:"English & Africa",f_all:"All 6,000",f_fta:"Public / FTA / Official",f_others:"Other repositories",f_playable:"Play in the browser",title_playable:"Playlists that play in the browser",tag_no_https:"No HTTPS · VLC only",tag_huge:"Very large",archived_title:"Archived playlist",archived_nohttps:"Removed from the site for having no HTTPS channels — it cannot play in the browser. It is kept in the Excel archive and the original link can open in VLC.",archived_huge:"Removed from the site for being very large — opening it here would freeze the phone. It is kept in the Excel archive and the original link can open in VLC.",archived_dead:"Removed from the site because the file no longer exists (HTTP 404 in the audit). It is recorded in the Excel archive.",archived_excel:"Download the Excel archive",not_found_title:"No playlist with that number",not_found_body:"Numbers run from 1 to 6,611. Those missing from the site are archived in the Excel file.",
advanced_note:"Inside an open playlist, advanced search also shows the channel filters: group, HTTPS only and favorites.",
paste_ph:"Or paste a .m3u / .m3u8 playlist link here…",test_btn:"Test and watch",
sug_title:"Suggestions in English",sug_sub:"Country lists from the iptv-org project. One click opens the channels and starts playing.",
open_watch:"Open and watch →",ad:"Advertisement",no_channel:"No channel selected",
no_channel_sub:"Pick a suggestion, a playlist, or paste a link to get started.",
quality:"Quality",quality_auto:"Automatic",quality_auto_rec:"Automatic (recommended)",
quality_note:"Quality can be changed when the channel offers several resolutions.",
copy_channel:"Copy channel link",channels_title:"Channels in this playlist",
channel_ph:"Search a channel in this playlist…",all_groups:"All groups",
only_https:"HTTPS streams only (play in the browser)",only_favs:"Favorites only ★",
more_channels:"Show more channels",more_playlists:"Show more playlists",
lists_hint:"lists · use the search at the top or advanced search to change the filter.",
faq_title:"Why don't some channels play here?",
faq_body:"The browser blocks HTTP streams on HTTPS sites, streams whose server does not let the browser read them, geo-protected streams, or streams that are offline. In those cases the channel may work in an external player such as VLC — use the “Copy channel link” button. Playlists and channels belong to their respective projects and broadcasters; Gitchannels is only an index and a player, it does not host or retransmit any stream.",
footer1:"<strong>Gitchannels</strong> — an index of third-party public links. Including a link does not guarantee legality, authorization or availability; check your rights in your jurisdiction and do not use these links to access paid content without authorization.",
removal:"Rights holders: request link removal",repo_data:"Repository and data (CSV/TXT)",
theme_auto:"Theme: Auto",theme_light:"Theme: Light",theme_dark:"Theme: Dark",
title_luso:"Playlists in English & Africa",title_all:"All playlists",
title_fta:"Public / FTA / official playlists",title_others:"Playlists from other repositories",
tag_fta:"Public/FTA",tag_community:"Community",entries:"entries",
open_btn:"Open and watch",copy_btn:"Copy link",original:"Original",copied:"Copied",copy_prompt:"Copy the link:",
index_loaded:"Index loaded from the Gitchannels repository.",
index_fail:"Could not load the index. Check your connection and reload — pasted-link testing still works.",
invalid_link:"Invalid link — it must start with http:// or https://",
testing:"Testing the playlist…",direct_stream:"Direct stream",tested_link:"Tested link",playlist_loaded:"Playlist loaded",
read_fail:"Could not read that playlist in the browser ({e}). That playlist’s server does not let the browser read it — the link may work in VLC. Copy it and test it there.",
no_channels:"The link responded ({ms} ms) but contains no recognizable M3U channels.",
invalid_playlist:"That link is not a valid M3U playlist — the server returned something else (a page, a binary file, or a direct stream with no list). No invented channels were shown. Try another playlist or copy the link into VLC.",trying_next:"That channel did not start — trying the next HTTPS channel…",
compressed_too_large:"That playlist is compressed and huge (hundreds of thousands of entries) — opening it here would freeze the phone. Copy the link with the button under the player and open it in VLC, or pick another playlist.",
buffering:"Loading… on a slow connection this can take a while. It is not an error — wait a bit or pick a lighter channel.",press_play_file:"This is a movie/direct file, so it does not start by itself or use data unasked. Press play when you want to watch.",
zap_prev:"◂ Previous",zap_next:"Next ▸",pager_prev:"◂ Previous",pager_next:"Next ▸",page_info:"Page {p} of {n}",recent_title:"Recently watched",recent_clear:"Clear",sort_number:"Sort: number",sort_name:"Sort: name A–Z",sort_channels:"Sort: most channels",nav_home:"Home",nav_playlists:"Playlists",feat_playlists:"M3U/M3U8 playlists tested and indexed",feat_player_t:"IPTV player",feat_player:"Watch channels in the browser",feat_search:"Find playlists and channels easily",feat_global_t:"Global organisation",feat_global:"By country, language and category",feat_export_t:"List export",feat_export:"Download as CSV, TXT and Excel",feat_favs_t:"Favourites",feat_favs:"Save your favourite channels",
playlist_ok:"Valid playlist: {n} channels ({h} over HTTPS), responded in {ms} ms.",
no_group:"No group",unnamed:"Unnamed channel",favorite:"Favorite",
http_blocked:"This channel is HTTP and the browser blocks it on an HTTPS site. Copy the link and open it in VLC, or pick an HTTPS channel.",
connecting:"Connecting to the channel…",
muted_autoplay:"Playing muted (the browser blocked autoplay with sound) — tap the player's speaker.",
press_play:"Press play on the player to start.",
stream_fail:"This stream did not play in the browser ({d}). Common causes: the server does not let the browser play it, geo-protection, expired token or offline channel. It may work in VLC with the copied link.",
watching:"Watching: ",play_error:"Error playing this channel in the browser. Try another channel or copy the link to VLC.",
q_single:"This channel offers a single quality — nothing to change.",
q_many:"This channel offers {n} qualities. On a weak connection, pick a lower one to avoid buffering.",
q_fixed:"Quality fixed at {q}. Switch back to Automatic to let the player decide based on your connection.",
q_auto_note:"Automatic quality: the player adjusts to your connection speed.",
q_safari:"In this browser (Safari/iPhone) quality is automatic and cannot be fixed manually."},
es:{nav_suggestions:"Sugerencias",nav_downloads:"Descargar",tab_playlists:"Playlists",kicker:"Guía de playlists públicas",kicker_lists:"listas probadas",
h1:"Elige una playlist.<br>Pulsa play.",
lede:"Busca en el índice, abre una lista y mira los canales aquí mismo. Si ya tienes un enlace M3U, pégalo y pruébalo en segundos.",
search_ph:"Buscar playlist — nombre, país, categoría o número… (ej.: angola, deporte, 1234)",search_hint:"¿No sabes el nombre? Cada playlist mantiene su número original (1 al 6.611) — busca solo por el número, ej.: 1234. Los números que faltan se archivaron en el Excel por no reproducirse en el navegador.",dl_title:"Descargar las listas",dl_sub:"En el sitio quedan las 6.000 playlists que se reproducen en el navegador. El Excel es el archivo completo de las 6.611 originales, incluidas las 611 archivadas y su motivo.",dl_excel:"Excel (.xlsx) — archivo completo (6.611)",dl_csv:"CSV — las del sitio (6.000)",dl_txt:"TXT — solo los enlaces",dl_luso:"CSV — portugués y África",dl_generating:"Generando el Excel…",dl_fail:"No pude generar/descargar ahora. Prueba el CSV o el repositorio del pie.",
advanced:"Búsqueda avanzada",advanced_close:"Cerrar búsqueda avanzada",show:"Mostrar:",
f_luso:"En español",f_all:"Todas las 6.000",f_fta:"Públicas / FTA / Oficiales",f_others:"Otros repositorios",f_playable:"Se reproducen en el navegador",title_playable:"Playlists que se reproducen en el navegador",tag_no_https:"Sin HTTPS · solo VLC",tag_huge:"Muy grande",archived_title:"Playlist archivada",archived_nohttps:"Se retiró del sitio por no tener canales HTTPS — no se reproduce en el navegador. Está en el archivo Excel y el enlace original puede abrirse en VLC.",archived_huge:"Se retiró del sitio por ser muy grande — abrirla aquí congelaría el teléfono. Está en el archivo Excel y el enlace original puede abrirse en VLC.",archived_dead:"Se retiró del sitio porque el archivo ya no existe (HTTP 404 en la auditoría). Está registrada en el archivo Excel.",archived_excel:"Descargar el archivo Excel",not_found_title:"Ninguna playlist con ese número",not_found_body:"Los números van del 1 al 6.611. Los que faltan en el sitio están archivados en el Excel.",
advanced_note:"Dentro de una playlist abierta, la búsqueda avanzada también muestra los filtros de canales: grupo, solo HTTPS y favoritos.",
paste_ph:"O pega aquí el enlace de una playlist .m3u / .m3u8…",test_btn:"Probar y ver",
sug_title:"Sugerencias en español",sug_sub:"Listas por país del proyecto iptv-org. Un clic abre los canales y empieza a reproducir.",
open_watch:"Abrir y ver →",ad:"Publicidad",no_channel:"Ningún canal seleccionado",
no_channel_sub:"Elige una sugerencia, una playlist o pega un enlace para empezar.",
quality:"Calidad",quality_auto:"Automática",quality_auto_rec:"Automática (recomendado)",
quality_note:"La calidad puede cambiarse cuando el canal ofrece varias resoluciones.",
copy_channel:"Copiar enlace del canal",channels_title:"Canales de esta playlist",
channel_ph:"Buscar un canal en esta playlist…",all_groups:"Todos los grupos",
only_https:"Solo streams HTTPS (se reproducen en el navegador)",only_favs:"Solo favoritos ★",
more_channels:"Mostrar más canales",more_playlists:"Mostrar más playlists",
lists_hint:"listas · usa la búsqueda de arriba o la búsqueda avanzada para cambiar el filtro.",
faq_title:"¿Por qué algunos canales no se reproducen aquí?",
faq_body:"El navegador bloquea streams HTTP en sitios HTTPS, streams cuyo servidor no deja que el navegador los lea, con protección geográfica o que están fuera de línea. En esos casos el canal puede funcionar en un reproductor externo como VLC — usa el botón «Copiar enlace del canal». Las playlists y los canales pertenecen a sus respectivos proyectos y emisores; Gitchannels es solo un índice y un reproductor, no aloja ni retransmite ningún stream.",
footer1:"<strong>Gitchannels</strong> — índice de enlaces públicos de terceros. Incluir un enlace no garantiza legalidad, autorización ni disponibilidad; verifica tus derechos en tu jurisdicción y no uses estos enlaces para acceder a contenido de pago sin autorización.",
removal:"Titulares de derechos: pedir la retirada de un enlace",repo_data:"Repositorio y datos (CSV/TXT)",
theme_auto:"Tema: Auto",theme_light:"Tema: Claro",theme_dark:"Tema: Oscuro",
title_luso:"Playlists en español",title_all:"Todas las playlists",
title_fta:"Playlists públicas / FTA / oficiales",title_others:"Playlists de otros repositorios",
tag_fta:"Pública/FTA",tag_community:"Comunitaria",entries:"entradas",
open_btn:"Abrir y ver",copy_btn:"Copiar enlace",original:"Original",copied:"Copiado",copy_prompt:"Copia el enlace:",
index_loaded:"Índice cargado desde el repositorio Gitchannels.",
index_fail:"No se pudo cargar el índice. Verifica la conexión y recarga — la prueba de enlaces pegados sigue funcionando.",
invalid_link:"Enlace no válido — debe empezar por http:// o https://",
testing:"Probando la playlist…",direct_stream:"Stream directo",tested_link:"Enlace probado",playlist_loaded:"Playlist cargada",
read_fail:"No se pudo leer esa playlist en el navegador ({e}). El servidor de esa playlist no deja que el navegador la lea — el enlace puede funcionar en VLC. Cópialo y pruébalo allí.",
no_channels:"El enlace respondió ({ms} ms) pero no contiene canales M3U reconocibles.",
invalid_playlist:"Ese enlace no es una playlist M3U válida — el servidor devolvió otra cosa (una página, un archivo binario o un stream directo sin lista). No se mostraron canales inventados. Prueba otra playlist o copia el enlace en VLC.",trying_next:"Ese canal no arrancó — probando el siguiente canal HTTPS…",
compressed_too_large:"Esa playlist viene comprimida y es gigante (cientos de miles de entradas) — abrirla aquí congelaría el teléfono. Copia el enlace con el botón bajo el reproductor y ábrela en VLC, o elige otra playlist.",
buffering:"Cargando… con una conexión lenta puede tardar. No es un error — espera un poco o elige un canal más ligero.",press_play_file:"Es una película/archivo directo, así que no arranca solo ni gasta datos sin pedirlo. Pulsa play cuando quieras verla.",
zap_prev:"◂ Anterior",zap_next:"Siguiente ▸",pager_prev:"◂ Anterior",pager_next:"Siguiente ▸",page_info:"Página {p} de {n}",recent_title:"Vistos recientemente",recent_clear:"Borrar",sort_number:"Ordenar: número",sort_name:"Ordenar: nombre A–Z",sort_channels:"Ordenar: más canales",nav_home:"Inicio",nav_playlists:"Playlists",feat_playlists:"Playlists M3U/M3U8 probadas e indexadas",feat_player_t:"Reproductor IPTV",feat_player:"Mira los canales en el navegador",feat_search:"Encuentra playlists y canales fácilmente",feat_global_t:"Organización global",feat_global:"Por país, idioma y categoría",feat_export_t:"Exportación de listas",feat_export:"Descarga en CSV, TXT y Excel",feat_favs_t:"Favoritos",feat_favs:"Guarda tus canales preferidos",
playlist_ok:"Playlist válida: {n} canales ({h} en HTTPS), respondió en {ms} ms.",
no_group:"Sin grupo",unnamed:"Canal sin nombre",favorite:"Favorito",
http_blocked:"Este canal es HTTP y el navegador lo bloquea en un sitio HTTPS. Copia el enlace y ábrelo en VLC, o elige un canal HTTPS.",
connecting:"Conectando al canal…",
muted_autoplay:"Reproduciendo sin sonido (el navegador bloqueó el autoplay con sonido) — toca el altavoz del reproductor.",
press_play:"Pulsa play en el reproductor para empezar.",
stream_fail:"Este stream no se reprodujo en el navegador ({d}). Causas comunes: el servidor no deja que el navegador lo reproduzca, protección geográfica, token caducado o canal fuera de línea. Puede funcionar en VLC con el enlace copiado.",
watching:"Viendo: ",play_error:"Error al reproducir este canal en el navegador. Prueba otro canal o copia el enlace a VLC.",
q_single:"Este canal solo ofrece una calidad — nada que cambiar.",
q_many:"Este canal ofrece {n} calidades. Con una conexión débil, elige una más baja para que no se detenga.",
q_fixed:"Calidad fija en {q}. Vuelve a Automática para que el reproductor decida según la conexión.",
q_auto_note:"Calidad automática: el reproductor se ajusta a la velocidad de la conexión.",
q_safari:"En este navegador (Safari/iPhone) la calidad es automática y no puede fijarse manualmente."},
fr:{nav_suggestions:"Suggestions",nav_downloads:"Télécharger",tab_playlists:"Playlists",kicker:"Guide des playlists publiques",kicker_lists:"listes testées",
h1:"Choisissez une playlist.<br>Appuyez sur play.",
lede:"Cherchez dans l'index, ouvrez une liste et regardez les chaînes ici même. Vous avez déjà un lien M3U ? Collez-le et testez-le en quelques secondes.",
search_ph:"Chercher une playlist — nom, pays, catégorie ou numéro… (ex. : angola, sport, 1234)",search_hint:"Vous ne connaissez pas le nom ? Chaque playlist garde son numéro d’origine (1 à 6 611) — cherchez par numéro, ex. : 1234. Les numéros manquants sont archivés dans l’Excel car illisibles dans le navigateur.",dl_title:"Télécharger les listes",dl_sub:"Le site garde les 6 000 playlists lisibles dans le navigateur. L’Excel est l’archive complète des 6 611 d’origine, dont les 611 archivées et leur motif.",dl_excel:"Excel (.xlsx) — archive complète (6 611)",dl_csv:"CSV — celles du site (6 000)",dl_txt:"TXT — liens seulement",dl_luso:"CSV — portugais & Afrique",dl_generating:"Génération de l’Excel…",dl_fail:"Impossible de générer/télécharger pour le moment. Essayez le CSV ou le dépôt en bas de page.",
advanced:"Recherche avancée",advanced_close:"Fermer la recherche avancée",show:"Afficher :",
f_luso:"En français & Afrique",f_all:"Toutes les 6 000",f_fta:"Publiques / FTA / Officielles",f_others:"Autres dépôts",f_playable:"Lisibles dans le navigateur",title_playable:"Playlists lisibles dans le navigateur",tag_no_https:"Sans HTTPS · VLC seulement",tag_huge:"Très grande",archived_title:"Playlist archivée",archived_nohttps:"Retirée du site car sans chaînes HTTPS — illisible dans le navigateur. Elle est dans l’archive Excel et le lien d’origine peut s’ouvrir dans VLC.",archived_huge:"Retirée du site car très grande — l’ouvrir ici gèlerait le téléphone. Elle est dans l’archive Excel et le lien d’origine peut s’ouvrir dans VLC.",archived_dead:"Retirée du site car le fichier n’existe plus (HTTP 404 lors de l’audit). Elle est enregistrée dans l’archive Excel.",archived_excel:"Télécharger l’archive Excel",not_found_title:"Aucune playlist avec ce numéro",not_found_body:"Les numéros vont de 1 à 6 611. Ceux absents du site sont archivés dans l’Excel.",
advanced_note:"Dans une playlist ouverte, la recherche avancée affiche aussi les filtres de chaînes : groupe, HTTPS uniquement et favoris.",
paste_ph:"Ou collez ici le lien d'une playlist .m3u / .m3u8…",test_btn:"Tester et regarder",
sug_title:"Suggestions en français",sug_sub:"Listes par pays du projet iptv-org. Un clic ouvre les chaînes et lance la lecture.",
open_watch:"Ouvrir et regarder →",ad:"Publicité",no_channel:"Aucune chaîne sélectionnée",
no_channel_sub:"Choisissez une suggestion, une playlist ou collez un lien pour commencer.",
quality:"Qualité",quality_auto:"Automatique",quality_auto_rec:"Automatique (recommandé)",
quality_note:"La qualité peut être modifiée lorsque la chaîne propose plusieurs résolutions.",
copy_channel:"Copier le lien de la chaîne",channels_title:"Chaînes de cette playlist",
channel_ph:"Chercher une chaîne dans cette playlist…",all_groups:"Tous les groupes",
only_https:"Flux HTTPS uniquement (lisibles dans le navigateur)",only_favs:"Favoris uniquement ★",
more_channels:"Afficher plus de chaînes",more_playlists:"Afficher plus de playlists",
lists_hint:"listes · utilisez la recherche en haut ou la recherche avancée pour changer le filtre.",
faq_title:"Pourquoi certaines chaînes ne se lisent-elles pas ici ?",
faq_body:"Le navigateur bloque les flux HTTP sur les sites HTTPS, les flux dont le serveur ne laisse pas le navigateur les lire, protégés géographiquement ou hors ligne. Dans ces cas, la chaîne peut fonctionner dans un lecteur externe comme VLC — utilisez le bouton « Copier le lien de la chaîne ». Les playlists et les chaînes appartiennent à leurs projets et diffuseurs respectifs ; Gitchannels n'est qu'un index et un lecteur, il n'héberge ni ne retransmet aucun flux.",
footer1:"<strong>Gitchannels</strong> — index de liens publics de tiers. L'inclusion d'un lien ne garantit ni légalité, ni autorisation, ni disponibilité ; vérifiez vos droits dans votre juridiction et n'utilisez pas ces liens pour accéder à du contenu payant sans autorisation.",
removal:"Ayants droit : demander le retrait d'un lien",repo_data:"Dépôt et données (CSV/TXT)",
theme_auto:"Thème : Auto",theme_light:"Thème : Clair",theme_dark:"Thème : Sombre",
title_luso:"Playlists en français & Afrique",title_all:"Toutes les playlists",
title_fta:"Playlists publiques / FTA / officielles",title_others:"Playlists d'autres dépôts",
tag_fta:"Publique/FTA",tag_community:"Communautaire",entries:"entrées",
open_btn:"Ouvrir et regarder",copy_btn:"Copier le lien",original:"Original",copied:"Copié",copy_prompt:"Copiez le lien :",
index_loaded:"Index chargé depuis le dépôt Gitchannels.",
index_fail:"Impossible de charger l'index. Vérifiez la connexion et rechargez — le test de lien collé fonctionne toujours.",
invalid_link:"Lien invalide — il doit commencer par http:// ou https://",
testing:"Test de la playlist…",direct_stream:"Flux direct",tested_link:"Lien testé",playlist_loaded:"Playlist chargée",
read_fail:"Impossible de lire cette playlist dans le navigateur ({e}). Le serveur de cette playlist ne laisse pas le navigateur la lire — le lien peut fonctionner dans VLC. Copiez-le et testez-le là-bas.",
no_channels:"Le lien a répondu ({ms} ms) mais ne contient aucune chaîne M3U reconnaissable.",
invalid_playlist:"Ce lien n’est pas une playlist M3U valide — le serveur a renvoyé autre chose (une page, un fichier binaire ou un flux direct sans liste). Aucune chaîne inventée n’a été affichée. Essayez une autre playlist ou copiez le lien dans VLC.",trying_next:"Cette chaîne n’a pas démarré — essai de la chaîne HTTPS suivante…",
compressed_too_large:"Cette playlist est compressée et énorme (des centaines de milliers d’entrées) — l’ouvrir ici gèlerait le téléphone. Copiez le lien avec le bouton sous le lecteur et ouvrez-la dans VLC, ou choisissez une autre playlist.",
buffering:"Chargement… sur une connexion lente, cela peut prendre un moment. Ce n’est pas une erreur — attendez un peu ou choisissez une chaîne plus légère.",press_play_file:"C’est un film/fichier direct : il ne démarre pas tout seul et ne consomme pas de données sans demande. Appuyez sur lecture quand vous voulez le regarder.",
zap_prev:"◂ Précédent",zap_next:"Suivant ▸",pager_prev:"◂ Précédent",pager_next:"Suivant ▸",page_info:"Page {p} sur {n}",recent_title:"Vus récemment",recent_clear:"Effacer",sort_number:"Trier : numéro",sort_name:"Trier : nom A–Z",sort_channels:"Trier : plus de chaînes",nav_home:"Accueil",nav_playlists:"Playlists",feat_playlists:"Playlists M3U/M3U8 testées et indexées",feat_player_t:"Lecteur IPTV",feat_player:"Regardez les chaînes dans le navigateur",feat_search:"Trouvez playlists et chaînes facilement",feat_global_t:"Organisation mondiale",feat_global:"Par pays, langue et catégorie",feat_export_t:"Export de listes",feat_export:"Téléchargez en CSV, TXT et Excel",feat_favs_t:"Favoris",feat_favs:"Gardez vos chaînes préférées",
playlist_ok:"Playlist valide : {n} chaînes ({h} en HTTPS), réponse en {ms} ms.",
no_group:"Sans groupe",unnamed:"Chaîne sans nom",favorite:"Favori",
http_blocked:"Cette chaîne est en HTTP et le navigateur la bloque sur un site HTTPS. Copiez le lien et ouvrez-le dans VLC, ou choisissez une chaîne HTTPS.",
connecting:"Connexion à la chaîne…",
muted_autoplay:"Lecture sans son (le navigateur a bloqué la lecture automatique avec son) — touchez le haut-parleur du lecteur.",
press_play:"Appuyez sur play dans le lecteur pour commencer.",
stream_fail:"Ce flux ne s'est pas lu dans le navigateur ({d}). Causes fréquentes : le serveur ne laisse pas le navigateur lire le flux, protection géographique, jeton expiré ou chaîne hors ligne. Il peut fonctionner dans VLC avec le lien copié.",
watching:"En cours : ",play_error:"Erreur de lecture de cette chaîne dans le navigateur. Essayez une autre chaîne ou copiez le lien dans VLC.",
q_single:"Cette chaîne ne propose qu'une seule qualité — rien à changer.",
q_many:"Cette chaîne propose {n} qualités. Avec une connexion faible, choisissez-en une plus basse pour éviter les arrêts.",
q_fixed:"Qualité fixée à {q}. Revenez à Automatique pour laisser le lecteur décider selon la connexion.",
q_auto_note:"Qualité automatique : le lecteur s'ajuste à la vitesse de la connexion.",
q_safari:"Dans ce navigateur (Safari/iPhone), la qualité est automatique et ne peut pas être fixée manuellement."}
};
const LANGS = ["pt", "en", "es", "fr"];
let langPref = localStorage.getItem("gitchannels-lang") || "auto";
let lang = LANGS.includes(langPref) ? langPref
  : (LANGS.includes((navigator.language || "pt").slice(0, 2).toLowerCase())
     ? (navigator.language || "pt").slice(0, 2).toLowerCase() : "en");
function t(key, vars) {
  let s = (I18N[lang] && I18N[lang][key]) || I18N.pt[key] || key;
  if (vars) for (const k in vars) s = s.replace("{" + k + "}", vars[k]);
  return s;
}

/* Sugestões por idioma: países da língua ativa (listas iptv-org verificadas) */
const SUGGESTIONS = {
  pt:[["Angola","ao"],["Portugal","pt"],["Brasil","br"],["Moçambique","mz"],["Cabo Verde","cv"]],
  en:[["United States","us"],["United Kingdom","uk"],["Nigeria","ng"],["South Africa","za"],["Ghana","gh"]],
  es:[["España","es"],["México","mx"],["Argentina","ar"],["Colombia","co"],["Chile","cl"]],
  fr:[["France","fr"],["Belgique","be"],["Suisse","ch"],["Sénégal","sn"],["Côte d’Ivoire","ci"]]
};
function renderSuggestions() {
  const list = document.querySelector(".suggestion-list");
  if (!list) return;
  list.innerHTML = (SUGGESTIONS[lang] || SUGGESTIONS.en).map(([name, code], i) =>
    `<li><button data-example="https://iptv-org.github.io/iptv/countries/${code}.m3u" data-name="${name}">` +
    `<span class="num">0${i + 1}</span><span class="sug-name">${name}</span>` +
    `<span class="sug-go">${t("open_watch")}</span></button></li>`).join("");
}

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-html]").forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  const advBtn = $("#advanced-toggle");
  advBtn.textContent = t($("#advanced-panel").hidden ? "advanced" : "advanced_close");
  updateThemeButton();
  renderSuggestions();
  $("#playlists-title").textContent = t(FILTER_TITLES[activeFilter] || "title_all");
  if (playlists.length) renderPlaylists();
  if (channels.length) renderChannels();
  if (hls && hls.levels && hls.levels.length > 1) setupQuality();
  else if (!currentStream) resetQuality();
}
$("#lang-select").value = langPref;
$("#lang-select").addEventListener("change", (e) => {
  langPref = e.target.value;
  localStorage.setItem("gitchannels-lang", langPref);
  lang = LANGS.includes(langPref) ? langPref
    : (LANGS.includes((navigator.language || "pt").slice(0, 2).toLowerCase())
       ? (navigator.language || "pt").slice(0, 2).toLowerCase() : "en");
  applyLang();
});

/* ---------- Tema claro/escuro (segue o dispositivo em Auto) ---------- */
let themePref = localStorage.getItem("gitchannels-theme") || "auto";
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const dark = themePref === "dark" || (themePref === "auto" && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  updateThemeButton();
}
function updateThemeButton() {
  $("#theme-toggle").textContent = t("theme_" + themePref);
}
$("#theme-toggle").addEventListener("click", () => {
  themePref = themePref === "auto" ? "light" : themePref === "light" ? "dark" : "auto";
  localStorage.setItem("gitchannels-theme", themePref);
  applyTheme();
});
darkQuery.addEventListener("change", () => { if (themePref === "auto") applyTheme(); });
applyTheme();


function setStatus(msg, kind = "") {
  statusEl.textContent = msg;
  statusEl.className = "status " + kind;
}
function initials(name) {
  const words = String(name || "?").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || "?") + (words[1]?.[0] || "")).toUpperCase();
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function isHttp(u) { try { const p = new URL(u); return p.protocol === "http:" || p.protocol === "https:"; } catch { return false; } }

/* ---------- CSV ---------- */
function parseCSV(text) {
  const rows = []; let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift();
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

async function loadIndex() {
  try {
    const [geral, luso, out] = await Promise.all([
      fetch(RAW + "aprovados_site.csv").then(r => r.text()),
      fetch(RAW + "lusofonos_africa.csv").then(r => r.text()),
      fetch(RAW + "outros_repositorios.csv").then(r => r.text()),
    ]);
    playlists = parseCSV(geral);
    lusofonos = new Set(parseCSV(luso).map(r => r.URL));
    outros = new Set(parseCSV(out).map(r => r.URL));
    $("#stat-playlists").textContent = playlists.length.toLocaleString("pt-PT");
    $("#data-note").textContent = t("index_loaded");
    renderPlaylists();
  } catch (e) {
    $("#data-note").textContent = t("index_fail");
  }
}

/* ---------- Playlists ---------- */

/* Subconjunto inicial por idioma: pt usa a lista curada lusófona/África;
   en/es/fr derivam dos caminhos por país do índice (countries/subdivisions/cities) */
const LANG_COUNTRIES = {
  en: ["us","uk","ng","za","gh","ca","au","ie","nz","ke"],
  es: ["es","mx","ar","co","cl","pe","ve","ec","gt","cu"],
  fr: ["fr","be","ch","sn","ci","cm","ml","bf","ne","ca"]
};
function inLangSubset(p, forLang) {
  const L = forLang || lang;
  if (L === "pt") return lusofonos.has(p.URL);
  const path = (p["Caminho no Repo"] || "").toLowerCase();
  const ccs = LANG_COUNTRIES[L] || LANG_COUNTRIES.en;
  if (new RegExp(`(countries|subdivisions|cities)/(${ccs.join("|")})([.\\-/]|$)`).test(path)) return true;
  if (L === "es") return /TDTChannels|ByD4rking/.test(p["Repositório / Origem"] || "") || path.includes("languages/spa");
  if (L === "fr") return path.includes("languages/fra") || path.includes("playlist_france");
  return false;
}

function filteredPlaylists() {
  const q = $("#playlist-search").value.trim().toLowerCase();
  const num = q.match(/^#?(\d{1,5})$/);
  if (num) return playlists.filter(p => String(p["#"]) === String(Number(num[1])));
  return playlists.filter(p => {
    if (activeFilter === "lang" && !inLangSubset(p)) return false;
    if (activeFilter === "outros" && !outros.has(p.URL)) return false;
    if (activeFilter === "fta" && !/Pública|FTA|Oficial/i.test(p["Nível de Confiança"] || "")) return false;
    if (activeFilter === "playable" &&
        !((parseFloat(p["Streams HTTPS"]) || 0) > 0 && (parseFloat(p["Tamanho (KB)"]) || 0) <= 6000)) return false;
    if (!q) return true;
    const hay = [p.URL, p["Repositório / Origem"], p.Categoria, p["Caminho no Repo"]].join(" ").toLowerCase();
    return q.split(/\s+/).every(w => hay.includes(w));
  });
}
function playlistLabel(p) {
  const path = (p["Caminho no Repo"] || "").replace(/\.(m3u8?|txt)$/i, "");
  const file = decodeURIComponent((p.URL.split("/").pop() || "").replace(/\.(m3u8?|gz)$/i, ""));
  return (p.Categoria && !/iptv-org \(gh-pages\)/i.test(p.Categoria) ? p.Categoria + " · " : "") + (path || file);
}
const FILTER_TITLES = { lang: "title_luso", all: "title_all", fta: "title_fta", outros: "title_others", playable: "title_playable" };
const ARCHIVED = {"277":["nohttps","https://raw.githubusercontent.com/keith-b-git/bbc-radio-m3u/master/bbc-radio-hls.m3u"],"359":["huge","https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/Filmes-Series.m3u8.gz"],"360":["huge","https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/CanaisBR01.m3u8.gz"],"361":["huge","https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/CanaisBR02.m3u8.gz"],"362":["huge","https://raw.githubusercontent.com/nenzinhu/iptv-brasil-2026/main/CanaisBR01.m3u8"],"363":["huge","https://raw.githubusercontent.com/nenzinhu/iptv-brasil-2026/main/CanaisBR02.m3u8"],"364":["huge","https://raw.githubusercontent.com/jhonatadev/Iptv-Brasil-2022/master/Canais2022.m3u8"],"365":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_Augusto.m3u"],"367":["huge","https://raw.githubusercontent.com/Ramys/Iptv-Brasil-2027/master/Filmes-Series-2.m3u8"],"368":["huge","https://raw.githubusercontent.com/Ramys/Iptv-Brasil-2027/master/CanaisBR02.m3u8"],"369":["huge","https://raw.githubusercontent.com/nenzinhu/iptv-brasil-2026/main/Filmes-Series.m3u8"],"370":["huge","https://raw.githubusercontent.com/Ramys/Iptv-Brasil-2027/master/Filmes-Series.m3u8"],"371":["huge","https://raw.githubusercontent.com/Ramys/Iptv-Brasil-2027/master/CanaisBR01.m3u8"],"372":["huge","https://raw.githubusercontent.com/Ramys/Iptv-Brasil-2027/master/Canais.m3u8"],"373":["huge","https://raw.githubusercontent.com/nenzinhu/iptv-brasil-2026/main/CanaisEuropa.m3u8"],"374":["nohttps","https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/CanaisIPTV.m3u8.gz"],"375":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_zakariya_plus.m3u"],"377":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_vodall_plus.m3u"],"380":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_erol59.m3u"],"381":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_memo.m3u"],"385":["huge","https://raw.githubusercontent.com/ByD4rking/Iptv-Chile-Master-CL/main/pluto/output/playlists/pluto_all.m3u"],"398":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_GSeHeJ87eY_plus.m3u"],"411":["nohttps","https://raw.githubusercontent.com/kimwang1978/collect-txt/main/assets/snapshot/2024-11-09%28M%29/20241109093833_tv.m3u"],"431":["nohttps","https://raw.githubusercontent.com/jhonatadev/Iptv-Brasil-2022/master/ListaCanais.m3u8"],"438":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_ji63ZDq7IC.m3u"],"439":["nohttps","https://raw.githubusercontent.com/nenzinhu/iptv-brasil-2026/main/CanaisBR03.m3u8"],"444":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/playlist_Lecloud.m3u"],"454":["nohttps","https://raw.githubusercontent.com/haudiobe/ATSC_ROUTE/HEAD/tmp.m3u8"],"487":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%AE%89%E5%BE%BD%E5%86%9C%E5%A4%A7.m3u"],"488":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_hamzasrikou.m3u"],"489":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_hamzasrikou_plus.m3u"],"493":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_mmcjwqokdl.m3u"],"504":["nohttps","https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/Canais.m3u8.gz"],"521":["nohttps","https://raw.githubusercontent.com/Riquel266/iptv-listas/main/CanaisBR03.m3u8"],"531":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/CCTV.m3u"],"532":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E6%92%AD%E7%94%B5%E5%8F%B0.m3u"],"561":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E6%88%90%E9%83%BD%E7%94%B5%E4%BF%A1udp%E7%BB%84%E6%92%AD.m3u"],"567":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B2%B3%E5%8C%97%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"570":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/LeTV.m3u"],"572":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E7%A7%BB%E5%8A%A82.m3u"],"573":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E7%94%B5%E4%BF%A1IPTV%E7%BB%84%E6%92%AD.m3u"],"577":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B2%B3%E5%8C%97%E8%81%94%E9%80%9A.m3u"],"581":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%BA%91%E5%8D%97%E6%98%86%E6%98%8E%E7%94%B5%E4%BF%A1.m3u"],"588":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E7%A7%BB%E5%8A%A8iptv.m3u"],"596":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%AE%89%E5%BE%BD%E5%86%9C%E5%A4%A72021.m3u"],"601":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"614":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%88%90%E9%83%BD%E7%A7%BB%E5%8A%A8%E7%BB%84%E6%92%AD.m3u"],"616":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%A7%BB%E5%8A%A8.m3u"],"617":["nohttps","https://raw.githubusercontent.com/treshi/daily-iptv.al/master/mattskoditv.m3u"],"619":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%AE%89%E5%BE%BD%E7%94%B5%E4%BF%A1IPTV.m3u"],"628":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%94%B5%E4%BF%A12025.m3u"],"650":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B2%B3%E5%8C%97%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"652":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E7%A7%BB%E5%8A%A82-202008.m3u"],"671":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B2%B3%E5%8D%97%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"672":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E9%9D%92%E5%B2%9B%E8%81%94%E9%80%9A.m3u"],"673":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%AD%A6%E6%B1%89%E7%94%B5%E4%BF%A1%E6%9C%80%E6%96%B0%E7%BB%84%E6%92%AD.m3u"],"682":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E7%94%B5%E4%BF%A1rtp%E7%BB%84%E6%92%AD.m3u"],"691":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B5%99%E6%B1%9F%E7%A7%BB%E5%8A%A8IPTV.m3u"],"693":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%A5%BF%E8%81%94%E9%80%9A.m3u"],"695":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E7%94%B5%E4%BF%A1.m3u"],"696":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%AE%89%E5%BE%BD%E7%94%B5%E4%BF%A1IPTV%E7%BB%84%E6%92%AD.m3u"],"701":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8D%97%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"713":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%B4%B5%E5%B7%9E%E7%A7%BB%E5%8A%A8.m3u"],"719":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B5%99%E6%B1%9F%E7%9C%81%E6%9D%AD%E5%B7%9E%E5%B8%82%E7%A7%BB%E5%8A%A8.m3u"],"727":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E7%94%B5%E4%BF%A1rtp%E7%BB%84%E6%92%AD.m3u"],"728":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E7%94%B5%E4%BF%A1IPTV.m3u"],"729":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%8C%97%E4%BA%AC%E8%81%94%E9%80%9AIPTV%E7%BB%84%E6%92%AD2022.m3u"],"730":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8D%97%E7%A7%BB%E5%8A%A8.m3u"],"731":["nohttps","https://raw.githubusercontent.com/cdyrh/live/main/tv/m3u/itv.m3u"],"732":["nohttps","https://raw.githubusercontent.com/fanmingming/live/main/tv/m3u/itv.m3u"],"733":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%A5%BF%E7%94%B5%E4%BF%A1.m3u"],"741":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%8C%97%E4%BA%AC%E7%A7%BB%E5%8A%A8IPTV.m3u"],"747":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E7%BB%84%E6%92%AD.m3u"],"749":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E8%A5%BF%E7%A7%BB%E5%8A%A8%E7%BB%84%E6%92%AD.m3u"],"754":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/_CCTVHD.m3u8"],"755":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%90%89%E6%9E%97%E7%94%B5%E4%BF%A1IPTVrtp.m3u"],"773":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"774":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E8%81%94%E9%80%9A.m3u"],"791":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%BA%91%E5%8D%97%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"795":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E8%A5%BF%E5%8D%97%E5%AE%81%E7%A7%BB%E5%8A%A8.m3u"],"796":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E8%A5%BF%E7%A7%BB%E5%8A%A8.m3u"],"801":["nohttps","https://raw.githubusercontent.com/qwerttvv/Beijing-IPTV/master/IPTV-Unicom-Scan-B.m3u"],"813":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-weifang.m3u"],"819":["nohttps","https://raw.githubusercontent.com/qwerttvv/Beijing-IPTV/master/IPTV-Mobile-Scan-A.m3u"],"820":["nohttps","https://raw.githubusercontent.com/qwerttvv/Beijing-IPTV/master/IPTV-Unicom-Scan-A.m3u"],"822":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%BD%E5%AE%B6%E7%9B%B4%E6%92%AD%E6%BA%90160%E5%A4%9A%E4%B8%AA%E5%85%A8%E9%83%A8%E6%9C%89%E6%95%88.m3u"],"823":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-qingdao.m3u"],"827":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%B4%B5%E5%B7%9E%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"829":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B2%B3%E5%8D%97%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"842":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-taian.m3u"],"846":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%86%85%E8%92%99%E5%8F%A4%E8%81%94%E9%80%9Audp%E7%BB%84%E6%92%AD.m3u"],"848":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B5%99%E6%B1%9F%E7%94%B5%E4%BF%A1.m3u"],"857":["nohttps","https://raw.githubusercontent.com/cdyrh/live/main/tv/m3u/demo.m3u"],"858":["nohttps","https://raw.githubusercontent.com/fanmingming/live/main/tv/m3u/demo.m3u"],"859":["nohttps","https://live.fanmingming.cn/tv/m3u/demo.m3u"],"863":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E6%88%90%E9%83%BD%E7%94%B5%E4%BF%A1IPTV.m3u"],"867":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E7%A7%BB%E5%8A%A82021-12.m3u8"],"869":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E7%94%B5%E4%BF%A1.m3u"],"877":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-dezhou.m3u"],"878":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-binzhou.m3u"],"879":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-jinan.m3u"],"880":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-dongying.m3u"],"881":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-heze.m3u"],"882":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-jining.m3u"],"883":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-liaocheng.m3u"],"884":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-laiwu.m3u"],"885":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-rizhao.m3u"],"886":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-weihai.m3u"],"887":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/unicast/unicast-aptv.m3u"],"888":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-linyi.m3u"],"889":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-yantai.m3u"],"890":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-zaozhuang.m3u"],"891":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/unicast/unicast-ku9.m3u"],"892":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/unicast/unicast-rtp2httpd.m3u"],"893":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/multicast-zibo.m3u"],"895":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E7%94%B5%E4%BF%A1RTSP.m3u"],"904":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%A4%A9%E6%B4%A5%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"905":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%A4%A9%E6%B4%A5%E8%81%94%E9%80%9Artp%E7%BB%84%E6%92%AD.m3u"],"906":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%AE%89%E5%BE%BD%E5%B9%BF%E7%94%B5.m3u"],"907":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%8A%E6%B5%B7%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"908":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%8A%E6%B5%B7%E8%81%94%E9%80%9AIPTV%E7%9B%B4%E6%92%AD%E6%BA%90.m3u"],"909":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E7%A7%BB%E5%8A%A8%E7%BB%84%E6%92%AD.m3u"],"910":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B2%B3%E5%8D%97%E8%81%94%E9%80%9A.m3u"],"912":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%94%B5%E4%BF%A12021-11.m3u"],"915":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B2%B3%E5%8C%97%E7%94%B5%E4%BF%A1IPTV.m3u"],"916":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B5%B7%E5%8D%97%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"917":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%99%95%E8%A5%BF%E5%9C%B0%E6%96%B9%E5%8F%B0.m3u"],"918":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8D%97%E7%94%B5%E4%BF%A1IPTV.m3u"],"919":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BE%BD%E5%AE%81%E5%B9%BF%E7%94%B5%E7%9B%B4%E6%92%AD%E6%BA%90.m3u"],"921":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%8C%97%E4%BA%AC%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"922":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B5%99%E6%B1%9F%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"923":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"931":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%A7%BB%E5%8A%A8IPTV201912.m3u"],"933":["nohttps","https://raw.githubusercontent.com/qwerttvv/Beijing-IPTV/master/IPTV-Unicom-Multicast.m3u"],"934":["nohttps","https://raw.githubusercontent.com/qwerttvv/Beijing-IPTV/master/IPTV-Mobile-Multicast.m3u"],"935":["nohttps","https://raw.githubusercontent.com/qwerttvv/Beijing-IPTV/master/IPTV-Mobile.m3u"],"936":["nohttps","https://raw.githubusercontent.com/qwerttvv/Beijing-IPTV/master/IPTV-Unicom.m3u"],"938":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%94%B5%E4%BF%A1rtsp.m3u"],"939":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8C%97%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"944":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%86%85%E8%92%99%E5%8F%A4%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"947":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E8%81%94%E9%80%9A%E5%8D%95%E6%92%AD.m3u"],"948":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E8%81%94%E9%80%9A%E5%8D%95%E6%92%AD%E6%BA%90.m3u"],"952":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%8A%E6%B5%B7%E8%81%94%E9%80%9AIPTV%E7%BB%84%E6%92%AD.m3u"],"953":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%8C%97%E4%BA%AC%E7%A7%BB%E5%8A%A8%E7%BB%84%E6%92%AD.m3u"],"954":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E8%81%94%E9%80%9Artp%E7%BB%84%E6%92%AD.m3u"],"957":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%94%B5%E4%BF%A1IPTV%E5%B8%A6%E5%8F%B0%E6%A0%87.m3u"],"958":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%B3%E9%A1%B6%E5%B1%B1%E5%AD%A6%E9%99%A2%E6%95%99%E8%82%B2%E7%BD%91IPTV.m3u"],"959":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E7%A7%BB%E5%8A%A8.m3u"],"960":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%99%95%E8%A5%BF%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"973":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%BB%91%E9%BE%99%E6%B1%9F%E7%A7%BB%E5%8A%A8.m3u"],"974":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%BB%91%E9%BE%99%E6%B1%9F%E7%A7%BB%E5%8A%A8.m3u8"],"995":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E8%A5%BF%E7%94%B5%E4%BF%A1rtsp.m3u"],"996":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%9D%AD%E5%B7%9E%E5%8D%8E%E6%95%B0%E7%9B%B4%E6%92%AD%E6%BA%90.m3u"],"997":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/CCTV%2B%E5%8D%AB%E8%A7%86%2B%E5%8C%97%E4%BA%AC%2B%E5%87%A4%E5%87%B0%2B%E6%8E%A2%E7%B4%A2%2B%E6%98%9F%E7%A9%BA%E5%8D%AB%E8%A7%86-%E5%8C%97%E4%BA%AC%E9%82%AE%E7%94%B5%E5%A4%A7%E5%AD%A6%E6%A0%A1%E5%9B%AD%E7%BD%91.m3u"],"998":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%86%85%E8%92%99%E5%8F%A4%E8%81%94%E9%80%9A.m3u"],"999":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%8C%97%E4%BA%AC%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"1000":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E8%A5%BF%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"1001":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E7%A7%BB%E5%8A%A8%E7%BB%84%E6%92%AD.m3u"],"1002":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E6%B3%B0%E5%B7%9E%E7%94%B5%E4%BF%A1.m3u"],"1003":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BE%BD%E5%AE%81%E7%94%B5%E4%BF%A1.m3u"],"1004":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E7%A7%BB%E5%8A%A8%E7%BB%84%E6%92%AD.m3u"],"1008":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E7%A7%BB%E5%8A%A8TV.m3u"],"1009":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8C%97%E7%A7%BB%E5%8A%A8rtsp.m3u"],"1012":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E6%9C%89%E7%BA%BF%E7%BB%84%E6%92%AD.m3u"],"1013":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BE%BD%E5%AE%81%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1019":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8C%97%E5%B9%BF%E7%94%B5%E7%9B%B4%E6%92%AD%E6%BA%90.m3u"],"1020":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%94%98%E8%82%83%E7%A7%BB%E5%8A%A8.m3u"],"1026":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E7%94%B5%E4%BF%A1%E5%8D%95%E6%92%AD%E6%BA%90.m3u"],"1029":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%A4%A9%E6%B4%A5%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"1030":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E7%A7%BB%E5%8A%A8.m3u"],"1034":["nohttps","https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/CanaisBR03.m3u8.gz"],"1036":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%AE%89%E5%BE%BD%E8%81%94%E9%80%9AIPTV.m3u"],"1037":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E7%A7%BB%E5%8A%A8iptv.m3u"],"1047":["nohttps","https://iptv-org.github.io/iptv/raw/ru_tvteleport.m3u"],"1048":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%99%95%E8%A5%BF%E7%94%B5%E4%BF%A1.m3u"],"1057":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E4%B8%9C%E8%8E%9E%E7%94%B5%E4%BF%A1rtsp.m3u"],"1065":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%A4%A9%E9%80%94%E4%BA%91.m3u"],"1066":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%99%95%E8%A5%BF%E7%A7%BB%E5%8A%A8.m3u"],"1076":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%98%93%E8%A7%86%E8%85%BE%E6%B9%96%E5%8C%97%E7%9C%81%E6%AD%A6%E6%B1%89%E5%B8%82%E7%A7%BB%E5%8A%A8.m3u"],"1077":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1081":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"1082":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E7%94%B5%E4%BF%A1.m3u"],"1083":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E7%94%B5%E4%BF%A1.m3u8"],"1084":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%A5%BF%E7%A7%BB%E5%8A%A8.m3u"],"1085":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%88%B1%E5%A5%87%E8%89%BACIBN%E5%8D%8E%E6%95%B0NewTV%E8%BD%AE%E6%92%AD.m3u"],"1087":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E8%81%94%E9%80%9Aiptv.m3u"],"1089":["nohttps","https://raw.githubusercontent.com/fanmingming/live/main/tv/m3u/Invalid/domainv6.m3u"],"1090":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%B4%B5%E5%B7%9E%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1097":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%A6%8F%E5%BB%BA%E7%94%B5%E4%BF%A1rtsp.m3u"],"1102":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B5%99%E6%B1%9F%E8%81%94%E9%80%9A.m3u"],"1103":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%94%98%E8%82%83%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"1107":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/CCTV%2B%E5%8D%AB%E8%A7%86-%E4%B8%8A%E6%B5%B7%E8%81%94%E9%80%9A.m3u"],"1108":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%B4%B5%E5%B7%9E%E8%81%94%E9%80%9A.m3u"],"1120":["nohttps","https://testingcf.jsdelivr.net/gh/YueChan/Live@main/IPTV.m3u"],"1121":["nohttps","https://raw.githubusercontent.com/YueChan/Live/main/IPTV.m3u"],"1122":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%A4%A7%E8%BF%9E%E8%81%94%E9%80%9AIPTV%E7%BB%84%E6%92%AD.m3u"],"1123":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%A5%BF%E7%A7%BB%E5%8A%A82021-12.m3u"],"1128":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/LookChina.m3u"],"1129":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%A5%BF%E5%B9%BF%E7%94%B5%E7%9B%B4%E6%92%AD%E6%BA%90.m3u"],"1130":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/MyTVlist.m3u8"],"1136":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E8%A5%BF%E5%A4%AA%E5%8E%9F%E8%81%94%E9%80%9A%E7%BB%84%E6%92%ADIPTV.m3u"],"1137":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%85%BE%E8%AE%AF%E4%BA%91.m3u"],"1139":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%8A%E6%B5%B7%E7%94%B5%E4%BF%A1iptv.m3u"],"1140":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%8A%E6%B5%B7%E7%94%B5%E4%BF%A1iptv.m3u8"],"1150":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%BB%91%E9%BE%99%E6%B1%9F%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1156":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1171":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8D%97%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD%E6%BA%90.m3u"],"1177":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E5%8D%97%E4%BA%AC%E7%94%B5%E4%BF%A12.m3u"],"1187":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%BB%91%E9%BE%99%E6%B1%9F%E7%A7%BB%E5%8A%A82021.m3u"],"1196":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E6%9C%89%E7%BA%BF.m3u"],"1204":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E7%94%98%E8%82%83%E7%A7%BB%E5%8A%A8202112.m3u8"],"1216":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E5%B9%BF%E7%94%B5.m3u"],"1217":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%A4%AE%E8%A7%86%2B%E5%8D%AB%E8%A7%86%2BNewTV%E5%B9%BF%E8%A5%BF%E7%A7%BB%E5%8A%A8%E6%BA%90.m3u"],"1226":["nohttps","https://raw.githubusercontent.com/jk2024988/TV2024/HEAD/s1.m3u"],"1229":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%86%85%E8%92%99%E8%81%94%E9%80%9A%E5%8D%95%E6%92%AD.m3u"],"1230":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E7%94%B5%E4%BF%A1%E7%BB%84%E6%92%AD.m3u"],"1239":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E8%81%94%E9%80%9A.m3u"],"1240":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BE%BD%E5%AE%81%E7%A7%BB%E5%8A%A8.m3u8"],"1244":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/CCTV%2B%E5%8D%AB%E8%A7%86-%E4%B8%8A%E6%B5%B7%E8%81%94%E9%80%9A%E6%BA%90.m3u"],"1245":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1246":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BE%BD%E5%AE%81%E8%81%94%E9%80%9A.m3u"],"1256":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%86%85%E8%92%99%E5%8F%A4%E7%94%B5%E4%BF%A1%E5%8D%95%E6%92%ADrtsp.m3u"],"1257":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%8C%97%E4%BA%AC%E7%A7%BB%E5%8A%A8.m3u"],"1258":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E4%B8%9C%E5%A8%81%E6%B5%B7%E7%A7%BB%E5%8A%A8.m3u"],"1259":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8C%97%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1260":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%87%8D%E5%BA%86%E5%B9%BF%E7%94%B5cqccn.m3u"],"1270":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/ZhanQi.m3u"],"1271":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%99%95%E8%A5%BF%E7%A7%BB%E5%8A%A8%E7%BB%84%E6%92%AD.m3u"],"1307":["nohttps","https://raw.githubusercontent.com/jk2024988/TV2024/HEAD/bb.m3u"],"1309":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E7%94%B5%E4%BF%A1IPTV.m3u"],"1310":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BD%AE%E6%92%AD_%E5%8D%8E%E6%95%B0.NewTV.SiTV.CIBN.m3u"],"1316":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E8%A5%BF%E8%81%94%E9%80%9AIPTV.m3u"],"1324":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B5%B7%E5%8D%97%E8%81%94%E9%80%9A%E7%BB%84%E6%92%AD.m3u"],"1325":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BD%AE%E6%92%AD_%E5%8D%8E%E6%95%B0%E6%B1%82%E7%B4%A2%E7%88%B1%E5%A5%87%E8%89%BACIBN.m3u"],"1349":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E8%A5%BF%E7%A7%BB%E5%8A%A82021.m3u"],"1361":["nohttps","https://iptv-org.github.io/iptv/locales/en/sources/ru_tvteleport.m3u"],"1364":["nohttps","https://iptv-org.github.io/iptv/locales/es/sources/ru_tvteleport.m3u"],"1367":["nohttps","https://iptv-org.github.io/iptv/sources/ru_tvteleport.m3u"],"1379":["nohttps","https://raw.githubusercontent.com/kimwang1978/collect-txt/main/assets/snapshot/2024-11-09%28M%29/20241109093810_TV-IPV4.m3u"],"1383":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9Ciptv.m3u"],"1399":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8D%97%E8%81%94%E9%80%9A.m3u"],"1404":["nohttps","https://raw.githubusercontent.com/kimwang1978/collect-txt/main/assets/snapshot/2024-11-09%28M%29/20241109093811_live.m3u"],"1421":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/_bak.m3u8"],"1428":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B9%BF%E4%B8%9C%E8%81%94%E9%80%9A.m3u"],"1442":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%8C%97%E4%BA%AC%E8%81%94%E9%80%9A.m3u"],"1443":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E7%A7%BB%E5%8A%A82022-7.m3u"],"1455":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B9%96%E5%8C%97%E7%94%B5%E4%BF%A1.m3u"],"1467":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%BA%91%E5%8D%97%E7%A7%BB%E5%8A%A8.m3u"],"1468":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%B1%9F%E8%8B%8F%E5%8D%97%E4%BA%AC%E7%94%B5%E4%BF%A1.m3u"],"1475":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/KoreaSD.m3u"],"1476":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%8A%E6%B5%B7%E7%94%B5%E4%BF%A1.m3u"],"1485":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%8A%E6%B5%B7%E7%A7%BB%E5%8A%A8.m3u"],"1486":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BD%AE%E6%92%AD_%E5%8D%8E%E6%95%B0.%E9%BB%91%E8%8E%93.NewTV.SiTV.CIBN.m3u"],"1491":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E6%9D%AD%E5%B7%9E%E7%A7%BB%E5%8A%A8.m3u"],"1492":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E8%BE%BD%E5%AE%81%E7%A7%BB%E5%8A%A8.m3u"],"1506":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%B1%B1%E8%A5%BF%E8%81%94%E9%80%9Aiptv.m3u"],"1534":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E7%94%B5%E4%BF%A1IPTV%E7%BB%84%E6%92%AD2021.m3u"],"1535":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E9%BB%91%E9%BE%99%E6%B1%9F%E7%A7%BB%E5%8A%A8iptv.m3u"],"1552":["nohttps","https://raw.githubusercontent.com/ohjust/IPTV/HEAD/1.m3u8"],"1574":["nohttps","https://raw.githubusercontent.com/fuinbr/IPTV/HEAD/yd.m3u"],"1595":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E4%B8%AD%E5%9B%BD%E5%B9%BF%E7%94%B5cctv%E5%8D%AB%E8%A7%86.m3u"],"1596":["nohttps","https://raw.githubusercontent.com/imDazui/Tvlist-awesome-m3u-m3u8/master/m3u/%E5%9B%9B%E5%B7%9D%E7%94%B5%E4%BF%A1IPTV.m3u"],"1622":["nohttps","https://raw.githubusercontent.com/danielqueiros/iptvPORTUGALmix/master/pt.m3u"],"1817":["nohttps","https://iptv-org.github.io/iptv/raw/mt_smashplus.m3u"],"1830":["nohttps","https://raw.githubusercontent.com/mametchikitty/Listas-IPTV/main/studio-ghibli-latino.m3u"],"2098":["nohttps","https://iptv-org.github.io/iptv/raw/cn_112114.m3u"],"2156":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/local/weifang.m3u"],"2213":["nohttps","https://raw.githubusercontent.com/BahyOsama/dinurunn/HEAD/ff.m3u8"],"2218":["nohttps","https://raw.githubusercontent.com/barbosa-a/IPTV/main/adult1.m3u8"],"2268":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/local/qingdao.m3u"],"2377":["nohttps","https://raw.githubusercontent.com/BahyOsama/dinurunn/HEAD/kk.m3u8"],"2378":["nohttps","https://raw.githubusercontent.com/BahyOsama/dinurunn/HEAD/ee.m3u8"],"2379":["nohttps","https://raw.githubusercontent.com/BahyOsama/dinurunn/HEAD/bb.m3u8"],"2446":["nohttps","https://raw.githubusercontent.com/plsy1/iptv/main/multicast/local/taian.m3u"],"2458":["nohttps","https://raw.githubusercontent.com/YipSzeho/PHTV/HEAD/TV.m3u"],"2530":["nohttps","https://iptv-org.github.io/iptv/countries/kg.m3u"],"2547":["nohttps","https://iptv-org.github.io/iptv/locales/en/countries/kg.m3u"],"2582":["nohttps","https://iptv-org.github.io/iptv/locales/es/countries/kg.m3u"],"2641":["nohttps","https://raw.githubusercontent.com/nthack/IPTVM3U/HEAD/GD.m3u"],"2647":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/mm.m3u"],"2747":["nohttps","https://raw.githubusercontent.com/BahyOsama/dinurunn/HEAD/qq.m3u8"],"2862":["nohttps","https://raw.githubusercontent.com/kaizhu256/node-demo-hls-encrypted/HEAD/hls.m3u8"],"3016":["nohttps","https://raw.githubusercontent.com/killo3967/weteve/main/tests/fixtures/list_manager/sample.m3u"],"3019":["nohttps","https://raw.githubusercontent.com/zx0316/webrtc-datachannel-h265/HEAD/s.m3u8"],"3108":["nohttps","https://iptv-org.github.io/iptv/locales/en/sources/mt_smashplus.m3u"],"3182":["nohttps","https://iptv-org.github.io/iptv/locales/es/sources/mt_smashplus.m3u"],"3224":["nohttps","https://iptv-org.github.io/iptv/sources/mt_smashplus.m3u"],"3262":["nohttps","https://raw.githubusercontent.com/olumalia/SimpleIPTVRoku/HEAD/1.m3u"],"3264":["nohttps","https://raw.githubusercontent.com/HeNy007/HeNy007.github.io/HEAD/2m.m3u8"],"3290":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/tj.m3u"],"3295":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/CNA.m3u8"],"3296":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/IDX.m3u8"],"3297":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/M%2B.m3u8"],"3298":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/JTV.m3u8"],"3299":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/AXN.m3u8"],"3300":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/KIX.m3u8"],"3301":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/NAT.m3u8"],"3351":["nohttps","https://iptv-org.github.io/iptv/languages/mak.m3u"],"3401":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/mak.m3u"],"3432":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/co-ant.m3u"],"3510":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/mak.m3u"],"3541":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/co-ant.m3u"],"3612":["nohttps","https://iptv-org.github.io/iptv/subdivisions/co-ant.m3u"],"3644":["nohttps","https://raw.githubusercontent.com/kicktv/html-editor/HEAD/2m.m3u8"],"3650":["nohttps","https://raw.githubusercontent.com/smaato/ssaitest/HEAD/c.m3u8"],"3651":["nohttps","https://raw.githubusercontent.com/CODERX24/tv/HEAD/AMC.m3u8"],"3704":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/uz.m3u"],"3708":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/MCE.m3u8"],"3709":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/TVN.m3u8"],"3711":["nohttps","https://raw.githubusercontent.com/ahmadbizar/m3u8/HEAD/NET.m3u8"],"3714":["nohttps","https://raw.githubusercontent.com/infinitel8p/Extreme-InfiniTV/main/tests/fixtures/m3u/extvlcopt-headers.m3u"],"3715":["nohttps","https://raw.githubusercontent.com/infinitel8p/Extreme-InfiniTV/main/tests/fixtures/m3u/alt-order.m3u"],"3716":["nohttps","https://raw.githubusercontent.com/infinitel8p/Extreme-InfiniTV/main/tests/fixtures/m3u/catchup.m3u"],"3717":["nohttps","https://raw.githubusercontent.com/infinitel8p/Extreme-InfiniTV/main/tests/fixtures/m3u/hls-master.m3u"],"3725":["nohttps","https://iptv-org.github.io/iptv/cities/brnat.m3u"],"3732":["nohttps","https://iptv-org.github.io/iptv/cities/comde.m3u"],"3811":["nohttps","https://iptv-org.github.io/iptv/languages/icr.m3u"],"3814":["nohttps","https://iptv-org.github.io/iptv/languages/lat.m3u"],"3824":["nohttps","https://iptv-org.github.io/iptv/languages/uig.m3u"],"3833":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/brnat.m3u"],"3857":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/comde.m3u"],"3920":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/icr.m3u"],"3923":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/lat.m3u"],"3933":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/uig.m3u"],"4009":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-alt.m3u"],"4021":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-per.m3u"],"4046":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/brnat.m3u"],"4053":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/comde.m3u"],"4132":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/icr.m3u"],"4135":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/lat.m3u"],"4145":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/uig.m3u"],"4222":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-alt.m3u"],"4234":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-per.m3u"],"4342":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-alt.m3u"],"4354":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-per.m3u"],"4372":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_faros_plus.m3u"],"4373":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_faros_plus%20%281%29.m3u"],"4380":["nohttps","https://raw.githubusercontent.com/mametchikitty/Listas-IPTV/main/test.m3u"],"4381":["nohttps","https://raw.githubusercontent.com/mametchikitty/Listas-IPTV/main/jefe-en-pa%C3%B1ales.m3u"],"4384":["nohttps","https://raw.githubusercontent.com/CODERX24/tv/HEAD/FOX.m3u8"],"4386":["nohttps","https://raw.githubusercontent.com/CODERX24/tv/HEAD/GSN.m3u8"],"4389":["nohttps","https://raw.githubusercontent.com/IPTV-MAX-M3U-PRO-NAEEM-MOLLA/Most-iptv-playlist-in-all-Country-/main/Discovery%20Bangla.m3u"],"4390":["nohttps","https://raw.githubusercontent.com/IPTV-MAX-M3U-PRO-NAEEM-MOLLA/Most-iptv-playlist-in-all-Country-/main/Suhshsjjsj299/Jsb9888/Danger%20don%27t%20entry/3.m3u"],"4423":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/bt.m3u"],"4430":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/ca-on.m3u"],"4440":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/co-ant.m3u"],"4441":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/co-nar.m3u"],"4442":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/co-cal.m3u"],"4444":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/co-cau.m3u"],"4446":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/co-cho.m3u"],"4451":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/co-sap.m3u"],"4456":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/do-25.m3u"],"4471":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/fo.m3u"],"4472":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/gb-wls.m3u"],"4476":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/gl.m3u"],"4498":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-09.m3u"],"4499":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-12.m3u"],"4500":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-08.m3u"],"4501":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-13.m3u"],"4502":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-10.m3u"],"4503":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-14.m3u"],"4504":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-11.m3u"],"4505":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/jp-27.m3u"],"4506":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/kg.m3u"],"4508":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/kr-11.m3u"],"4513":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/kr-45.m3u"],"4516":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/me-20.m3u"],"4543":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/pk-is.m3u"],"4546":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/py-7.m3u"],"4551":["nohttps","https://raw.githubusercontent.com/Romaxa55/world_ip_tv/master/output/ss.m3u"],"4573":["nohttps","https://raw.githubusercontent.com/amtoresize/live/HEAD/g6.m3u8"],"4580":["nohttps","https://raw.githubusercontent.com/amtoresize/live/HEAD/g2.m3u8"],"4581":["nohttps","https://raw.githubusercontent.com/amtoresize/live/HEAD/g7.m3u8"],"4586":["nohttps","https://raw.githubusercontent.com/aufannada/streaming/HEAD/axn.m3u8"],"4588":["nohttps","https://raw.githubusercontent.com/aufannada/streaming/HEAD/hbo.m3u8"],"4594":["nohttps","https://raw.githubusercontent.com/fanmingming/live/main/assets/nosignal.m3u8"],"4628":["dead","https://iptv-org.github.io/iptv/cities/brcas.m3u"],"4629":["dead","https://iptv-org.github.io/iptv/cities/brcdi.m3u"],"4630":["dead","https://iptv-org.github.io/iptv/cities/brcxs.m3u"],"4643":["nohttps","https://iptv-org.github.io/iptv/cities/brsje.m3u"],"4645":["dead","https://iptv-org.github.io/iptv/cities/brrio.m3u"],"4646":["nohttps","https://iptv-org.github.io/iptv/cities/brssp.m3u"],"4647":["dead","https://iptv-org.github.io/iptv/cities/brsms.m3u"],"4650":["nohttps","https://iptv-org.github.io/iptv/cities/brvis.m3u"],"4657":["nohttps","https://iptv-org.github.io/iptv/cities/caiql.m3u"],"4674":["nohttps","https://iptv-org.github.io/iptv/cities/comzl.m3u"],"4675":["nohttps","https://iptv-org.github.io/iptv/cities/cosac.m3u"],"4680":["nohttps","https://iptv-org.github.io/iptv/cities/cosij.m3u"],"4697":["nohttps","https://iptv-org.github.io/iptv/cities/dosti.m3u"],"4712":["nohttps","https://iptv-org.github.io/iptv/cities/esbai.m3u"],"4714":["nohttps","https://iptv-org.github.io/iptv/cities/esboi.m3u"],"4758":["nohttps","https://iptv-org.github.io/iptv/cities/idbpn.m3u"],"4761":["nohttps","https://iptv-org.github.io/iptv/cities/id5ss.m3u"],"4763":["nohttps","https://iptv-org.github.io/iptv/cities/idabu.m3u"],"4764":["nohttps","https://iptv-org.github.io/iptv/cities/idmdc.m3u"],"4765":["nohttps","https://iptv-org.github.io/iptv/cities/idmdi.m3u"],"4766":["nohttps","https://iptv-org.github.io/iptv/cities/idpdg.m3u"],"4769":["nohttps","https://iptv-org.github.io/iptv/cities/idsrg.m3u"],"4787":["nohttps","https://iptv-org.github.io/iptv/cities/kradg.m3u"],"4795":["nohttps","https://iptv-org.github.io/iptv/cities/peaqp.m3u"],"4800":["nohttps","https://iptv-org.github.io/iptv/cities/krcoj.m3u"],"4802":["nohttps","https://iptv-org.github.io/iptv/cities/krmok.m3u"],"4804":["nohttps","https://iptv-org.github.io/iptv/cities/meulc.m3u"],"4813":["nohttps","https://iptv-org.github.io/iptv/cities/pkisb.m3u"],"4830":["nohttps","https://iptv-org.github.io/iptv/cities/uscrz.m3u"],"4846":["nohttps","https://iptv-org.github.io/iptv/cities/usfxg.m3u"],"4938":["nohttps","https://iptv-org.github.io/iptv/cities/usxmg.m3u"],"4947":["nohttps","https://iptv-org.github.io/iptv/countries/ax.m3u"],"4955":["nohttps","https://iptv-org.github.io/iptv/countries/fo.m3u"],"4957":["nohttps","https://iptv-org.github.io/iptv/countries/gl.m3u"],"4972":["nohttps","https://iptv-org.github.io/iptv/countries/ss.m3u"],"4983":["nohttps","https://iptv-org.github.io/iptv/languages/aho.m3u"],"4984":["nohttps","https://iptv-org.github.io/iptv/languages/aii.m3u"],"4996":["nohttps","https://iptv-org.github.io/iptv/languages/czh.m3u"],"5000":["nohttps","https://iptv-org.github.io/iptv/languages/ewe.m3u"],"5007":["nohttps","https://iptv-org.github.io/iptv/languages/grn.m3u"],"5016":["nohttps","https://iptv-org.github.io/iptv/languages/kbp.m3u"],"5019":["nohttps","https://iptv-org.github.io/iptv/languages/kon.m3u"],"5022":["nohttps","https://iptv-org.github.io/iptv/languages/lah.m3u"],"5025":["nohttps","https://iptv-org.github.io/iptv/languages/lua.m3u"],"5028":["nohttps","https://iptv-org.github.io/iptv/languages/mkw.m3u"],"5029":["nohttps","https://iptv-org.github.io/iptv/languages/nan.m3u"],"5035":["nohttps","https://iptv-org.github.io/iptv/languages/pga.m3u"],"5036":["nohttps","https://iptv-org.github.io/iptv/languages/que.m3u"],"5092":["dead","https://iptv-org.github.io/iptv/locales/en/cities/brcxs.m3u"],"5104":["dead","https://iptv-org.github.io/iptv/locales/en/cities/brrio.m3u"],"5106":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/brsje.m3u"],"5108":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/brssp.m3u"],"5109":["dead","https://iptv-org.github.io/iptv/locales/en/cities/brsms.m3u"],"5111":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/brvis.m3u"],"5114":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/caiql.m3u"],"5130":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/comzl.m3u"],"5133":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/cosij.m3u"],"5134":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/cosac.m3u"],"5151":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/dosti.m3u"],"5168":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/esbai.m3u"],"5169":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/esboi.m3u"],"5198":["nohttps","https://iptv-org.github.io/iptv/languages/aym.m3u"],"5213":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/id5ss.m3u"],"5215":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/idabu.m3u"],"5216":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/idbpn.m3u"],"5218":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/idmdc.m3u"],"5219":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/idmdi.m3u"],"5220":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/idpdg.m3u"],"5224":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/idsrg.m3u"],"5225":["dead","https://iptv-org.github.io/iptv/locales/en/cities/brcdi.m3u"],"5226":["dead","https://iptv-org.github.io/iptv/locales/en/cities/brcas.m3u"],"5247":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/kradg.m3u"],"5250":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/krcoj.m3u"],"5251":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/krmok.m3u"],"5256":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/meulc.m3u"],"5263":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/peaqp.m3u"],"5268":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/pkisb.m3u"],"5306":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/uscrz.m3u"],"5324":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/usfxg.m3u"],"5418":["nohttps","https://iptv-org.github.io/iptv/locales/en/countries/ax.m3u"],"5429":["nohttps","https://iptv-org.github.io/iptv/locales/en/cities/usxmg.m3u"],"5434":["nohttps","https://iptv-org.github.io/iptv/locales/en/countries/gl.m3u"],"5452":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/aho.m3u"],"5453":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/aii.m3u"],"5459":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/aym.m3u"],"5468":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/czh.m3u"],"5471":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/ewe.m3u"],"5473":["nohttps","https://iptv-org.github.io/iptv/locales/en/countries/fo.m3u"],"5479":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/grn.m3u"],"5488":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/kbp.m3u"],"5490":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/kon.m3u"],"5492":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/lah.m3u"],"5494":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/lua.m3u"],"5498":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/mkw.m3u"],"5499":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/nan.m3u"],"5505":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/pga.m3u"],"5533":["nohttps","https://iptv-org.github.io/iptv/locales/en/countries/ss.m3u"],"5551":["nohttps","https://iptv-org.github.io/iptv/locales/en/languages/que.m3u"],"5563":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ar-f.m3u"],"5581":["dead","https://iptv-org.github.io/iptv/locales/en/subdivisions/br-ma.m3u"],"5582":["dead","https://iptv-org.github.io/iptv/locales/en/subdivisions/br-pa.m3u"],"5585":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ca-nu.m3u"],"5592":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/co-cal.m3u"],"5594":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/co-cho.m3u"],"5595":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/co-cau.m3u"],"5598":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/co-suc.m3u"],"5601":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/co-sap.m3u"],"5616":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/do-25.m3u"],"5636":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/es-gu.m3u"],"5674":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/kr-47.m3u"],"5676":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/me-20.m3u"],"5691":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/pk-is.m3u"],"5698":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-al.m3u"],"5699":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-irk.m3u"],"5702":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-kha.m3u"],"5704":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-kos.m3u"],"5710":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-rya.m3u"],"5712":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-tom.m3u"],"5713":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/ru-spe.m3u"],"5750":["dead","https://iptv-org.github.io/iptv/locales/es/cities/brcas.m3u"],"5754":["dead","https://iptv-org.github.io/iptv/locales/es/cities/brcdi.m3u"],"5756":["dead","https://iptv-org.github.io/iptv/locales/es/cities/brcxs.m3u"],"5767":["dead","https://iptv-org.github.io/iptv/locales/es/cities/brrio.m3u"],"5768":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/brsje.m3u"],"5772":["dead","https://iptv-org.github.io/iptv/locales/es/cities/brsms.m3u"],"5773":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/brssp.m3u"],"5774":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/brvis.m3u"],"5780":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/caiql.m3u"],"5799":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/comzl.m3u"],"5800":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/cosij.m3u"],"5801":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/cosac.m3u"],"5813":["nohttps","https://iptv-org.github.io/iptv/locales/en/sources/ss.m3u"],"5820":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/dosti.m3u"],"5840":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/esbai.m3u"],"5841":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/esboi.m3u"],"5885":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/id5ss.m3u"],"5887":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/idabu.m3u"],"5889":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/idbpn.m3u"],"5890":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/idmdc.m3u"],"5891":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/idmdi.m3u"],"5892":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/idpdg.m3u"],"5893":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/idsrg.m3u"],"5913":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/kradg.m3u"],"5914":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/krcoj.m3u"],"5917":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/krmok.m3u"],"5919":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/meulc.m3u"],"5931":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/peaqp.m3u"],"5932":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/pkisb.m3u"],"5970":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/uscrz.m3u"],"5985":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/usfxg.m3u"],"6029":["nohttps","https://iptv-org.github.io/iptv/locales/en/subdivisions/co-nar.m3u"],"6080":["nohttps","https://iptv-org.github.io/iptv/locales/es/cities/usxmg.m3u"],"6088":["nohttps","https://iptv-org.github.io/iptv/locales/es/countries/ax.m3u"],"6091":["nohttps","https://iptv-org.github.io/iptv/locales/es/countries/fo.m3u"],"6094":["nohttps","https://iptv-org.github.io/iptv/locales/es/countries/gl.m3u"],"6104":["nohttps","https://iptv-org.github.io/iptv/locales/es/countries/ss.m3u"],"6113":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/aho.m3u"],"6115":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/aii.m3u"],"6119":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/aym.m3u"],"6129":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/czh.m3u"],"6132":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/ewe.m3u"],"6138":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/kbp.m3u"],"6140":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/kon.m3u"],"6142":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/lah.m3u"],"6146":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/lua.m3u"],"6149":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/mkw.m3u"],"6150":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/nan.m3u"],"6156":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/pga.m3u"],"6157":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/que.m3u"],"6179":["nohttps","https://iptv-org.github.io/iptv/locales/es/languages/grn.m3u"],"6213":["nohttps","https://iptv-org.github.io/iptv/locales/es/sources/ss.m3u"],"6221":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ar-f.m3u"],"6239":["dead","https://iptv-org.github.io/iptv/locales/es/subdivisions/br-ma.m3u"],"6241":["dead","https://iptv-org.github.io/iptv/locales/es/subdivisions/br-pa.m3u"],"6244":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ca-nu.m3u"],"6250":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/co-cal.m3u"],"6253":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/co-cho.m3u"],"6254":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/co-nar.m3u"],"6258":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/co-suc.m3u"],"6262":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/co-sap.m3u"],"6273":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/do-25.m3u"],"6291":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/es-gu.m3u"],"6329":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/kr-47.m3u"],"6332":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/me-20.m3u"],"6345":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/pk-is.m3u"],"6351":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-al.m3u"],"6352":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-irk.m3u"],"6355":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-kha.m3u"],"6357":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-kos.m3u"],"6364":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-rya.m3u"],"6365":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-spe.m3u"],"6366":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/ru-tom.m3u"],"6388":["nohttps","https://iptv-org.github.io/iptv/locales/es/subdivisions/co-cau.m3u"],"6392":["nohttps","https://iptv-org.github.io/iptv/raw/ss.m3u"],"6419":["nohttps","https://iptv-org.github.io/iptv/sources/ss.m3u"],"6428":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ar-f.m3u"],"6445":["dead","https://iptv-org.github.io/iptv/subdivisions/br-ma.m3u"],"6447":["dead","https://iptv-org.github.io/iptv/subdivisions/br-pa.m3u"],"6450":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ca-nu.m3u"],"6458":["nohttps","https://iptv-org.github.io/iptv/subdivisions/co-cal.m3u"],"6459":["nohttps","https://iptv-org.github.io/iptv/subdivisions/co-cau.m3u"],"6460":["nohttps","https://iptv-org.github.io/iptv/subdivisions/co-nar.m3u"],"6461":["nohttps","https://iptv-org.github.io/iptv/subdivisions/co-cho.m3u"],"6466":["nohttps","https://iptv-org.github.io/iptv/subdivisions/co-suc.m3u"],"6467":["nohttps","https://iptv-org.github.io/iptv/subdivisions/co-sap.m3u"],"6482":["nohttps","https://iptv-org.github.io/iptv/subdivisions/do-25.m3u"],"6502":["nohttps","https://iptv-org.github.io/iptv/subdivisions/es-gu.m3u"],"6540":["nohttps","https://iptv-org.github.io/iptv/subdivisions/kr-47.m3u"],"6541":["nohttps","https://iptv-org.github.io/iptv/subdivisions/me-20.m3u"],"6557":["nohttps","https://iptv-org.github.io/iptv/subdivisions/pk-is.m3u"],"6563":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-al.m3u"],"6566":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-irk.m3u"],"6569":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-kha.m3u"],"6570":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-kos.m3u"],"6577":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-rya.m3u"],"6578":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-spe.m3u"],"6579":["nohttps","https://iptv-org.github.io/iptv/subdivisions/ru-tom.m3u"],"6586":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_atv1_plus.m3u"],"6587":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_epistrofi.m3u"],"6588":["nohttps","https://raw.githubusercontent.com/isactrue/iptv-brasil/master/tv_channels_epistrofi_plus.m3u"],"6596":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/ax.m3u8"],"6597":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/cbs.m3u8"],"6598":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/usa.m3u8"],"6599":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/dw.m3u8"],"6600":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/nik.m3u8"],"6601":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/tvp.m3u8"],"6602":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/dwk.m3u8"],"6603":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/b3s.m3u8"],"6604":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/rtp.m3u8"],"6605":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/b1s.m3u8"],"6606":["nohttps","https://raw.githubusercontent.com/kusnadipepenk/campeign/HEAD/rtv.m3u8"],"6607":["nohttps","https://raw.githubusercontent.com/mametchikitty/Listas-IPTV/main/animal-crossing.m3u"],"6608":["nohttps","https://raw.githubusercontent.com/mametchikitty/Listas-IPTV/main/peliculas.m3u"],"6609":["nohttps","https://raw.githubusercontent.com/mametchikitty/Listas-IPTV/main/appleott/Winnie%20the%20Pooh%20%282011%29.m3u"],"6610":["nohttps","https://raw.githubusercontent.com/mametchikitty/Listas-IPTV/main/super-mario-bros-la-pelicula.m3u"]};
function renderPlaylists() {
  $("#playlists-title").textContent = t(FILTER_TITLES[activeFilter] || "title_all");
  const list = filteredPlaylists();
  const sortMode = ($("#playlist-sort") || {}).value || "number";
  if (sortMode === "name") list.sort((a, b) => playlistLabel(a).localeCompare(playlistLabel(b)));
  else if (sortMode === "channels") list.sort((a, b) =>
    (parseInt(b["Canais / Entradas"], 10) || 0) - (parseInt(a["Canais / Entradas"], 10) || 0));
  $("#playlist-count").textContent = list.length.toLocaleString("pt-PT");
  const ul = $("#playlist-list"); ul.innerHTML = "";
  const frag = document.createDocumentFragment();
  for (const p of list.slice(0, playlistShown)) {
    const li = document.createElement("li");
    const fta = /Pública|FTA|Oficial/i.test(p["Nível de Confiança"] || "");
    const noHttps = !((parseFloat(p["Streams HTTPS"]) || 0) > 0);
    const huge = (parseFloat(p["Tamanho (KB)"]) || 0) > 6000;
    li.innerHTML =
      `<div class="pl-title"><span class="pl-num">#${esc(p["#"])}</span> ${esc(playlistLabel(p))}</div>
       <div class="pl-meta"><span class="tag${fta ? " fta" : ""}">${fta ? t("tag_fta") : t("tag_community")}</span>` +
       (noHttps ? `<span class="tag warn-tag">${t("tag_no_https")}</span>` : "") +
       (huge ? `<span class="tag warn-tag">${t("tag_huge")}</span>` : "") +
       `${esc(p["Repositório / Origem"])} · ${esc(p["Canais / Entradas"])} ${t("entries")} · ${esc(p["Streams HTTPS"])} HTTPS</div>
       <div class="pl-actions">
         <button class="btn small solid" data-open>${t("open_btn")}</button>
         <button class="btn small outline" data-copy>${t("copy_btn")}</button>
         <a class="btn small outline" href="${esc(p.URL)}" target="_blank" rel="noopener">${t("original")}</a>
       </div>`;
    li.querySelector("[data-open]").onclick = () => loadPlaylist(p.URL, "#" + p["#"] + " · " + playlistLabel(p), p);
    li.querySelector("[data-copy]").onclick = (e) => copyText(p.URL, e.target);
    frag.appendChild(li);
  }
  ul.appendChild(frag);
  $("#more-playlists").hidden = list.length <= playlistShown;
  const qNum = $("#playlist-search").value.trim().match(/^#?(\d{1,5})$/);
  if (!list.length && qNum && playlists.length) {
    const n = String(Number(qNum[1]));
    const arch = ARCHIVED[n];
    const li = document.createElement("li");
    li.className = "archived-card";
    if (arch) {
      li.innerHTML =
        `<div class="pl-title"><span class="pl-num">#${n}</span> ${t("archived_title")}</div>
         <div class="pl-meta">${t("archived_" + arch[0])}</div>
         <div class="pl-actions">
           <button class="btn small outline" data-copy-arch>${t("copy_btn")}</button>
           <button class="btn small solid" data-dl-arch>${t("archived_excel")}</button>
         </div>`;
      li.querySelector("[data-copy-arch]").onclick = (e) => copyText(arch[1], e.target);
      li.querySelector("[data-dl-arch]").onclick = () => $("#dl-excel").click();
    } else {
      li.innerHTML =
        `<div class="pl-title"><span class="pl-num">#${n}</span> ${t("not_found_title")}</div>
         <div class="pl-meta">${t("not_found_body")}</div>`;
    }
    ul.appendChild(li);
  }
}
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); if (btn) { const old = btn.textContent; btn.textContent = t("copied"); setTimeout(() => btn.textContent = old, 1500); } }
  catch { prompt(t("copy_prompt"), text); }
}

/* ---------- M3U ---------- */
function cleanChannelName(name) {
  let n = String(name || "").replace(/[\u0000-\u001f\u007f\ufffd]/g, " ").trim();
  if (/%[0-9a-f]{2}/i.test(n)) {
    try { const d = decodeURIComponent(n); if (!d.includes("\ufffd")) n = d; } catch { /* mantém */ }
  }
  n = n.replace(/\s+/g, " ").trim();
  const pct = (n.match(/%[0-9a-f]{2}/gi) || []).length * 3;
  if (!n || pct / Math.max(n.length, 1) > 0.35) return t("unnamed");
  return n.length > 120 ? n.slice(0, 117) + "…" : n;
}
function plausibleStreamLine(line) {
  if (!line || line.length > 2048 || /[\s<>\u0000-\u001f\u007f\ufffd]/.test(line)) return false;
  if (/^https?:\/\//i.test(line)) return true;
  return /\.(m3u8|m3u|mp4|m4v|mp3|aac|ts|mpd)(\?|#|$)/i.test(line);
}
function parseM3U(text, baseUrl) {
  const out = []; let info = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      const attrs = {};
      for (const m of line.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1].toLowerCase()] = m[2];
      const group = attrs["group-title"] || "";
      info = { name: cleanChannelName(line.slice(line.lastIndexOf(",") + 1)),
               group: cleanChannelName(group) === t("unnamed") ? "" : group,
               logo: attrs["tvg-logo"] || "" };
    } else if (!line.startsWith("#")) {
      if (!plausibleStreamLine(line)) { info = null; continue; }
      let url = line;
      try { url = new URL(line, baseUrl).href; } catch { info = null; continue; }
      if (isHttp(url)) out.push({ ...(info || { name: t("unnamed"), group: "", logo: "" }), url });
      info = null;
    }
  }
  return out;
}


function clearPlayer() {
  if (hls) { hls.destroy(); hls = null; }
  clearTimeout(playTimer);
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.controls = false;
}

async function fetchCapped(url, maxBytes) {
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const declared = Number(r.headers.get("content-length") || 0);
  if (declared > maxBytes) { try { r.body.cancel(); } catch {} throw new Error("too-large"); }
  if (!r.body || !r.body.getReader) {
    const buf = await r.arrayBuffer();
    if (buf.byteLength > maxBytes) throw new Error("too-large");
    return buf;
  }
  const reader = r.body.getReader();
  const chunks = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { try { reader.cancel(); } catch {} throw new Error("too-large"); }
    chunks.push(value);
  }
  const out = new Uint8Array(total); let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out.buffer;
}
function refuseHuge(url, label) {
  currentStream = url; $("#copy-stream").hidden = false;
  $("#now-title").textContent = label || t("playlist_loaded");
  $("#now-sub").textContent = url;
  clearPlayer(); setStatus(t("compressed_too_large"), "warn");
  document.querySelector(".player-card").scrollIntoView({ behavior: "smooth", block: "start" });
}
async function loadPlaylist(url, label, meta) {
  if (!isHttp(url)) { setStatus(t("invalid_link"), "err"); return; }
  // O índice já sabe o tamanho: gigante nem se tenta descarregar.
  if (meta && (parseFloat(meta["Tamanho (KB)"]) || 0) > 6000) { refuseHuge(url, label); return; }
  setStatus(t("testing"));
  const t0 = performance.now();
  let text;
  try {
    const isGz = /\.gz(\?|$)/i.test(url);
    const buf = await fetchCapped(url, isGz ? 1500000 : 8000000);
    const bytes = new Uint8Array(buf);
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) { // gzip
      if (!window.DecompressionStream) { refuseHuge(url, label); return; }
      const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
      const reader = stream.getReader();
      const dec = new TextDecoder("utf-8");
      text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        if (text.length > 6000000) { try { reader.cancel(); } catch {} throw new Error("too-large"); }
      }
      text += dec.decode();
    } else {
      text = new TextDecoder("utf-8").decode(buf);
    }
    if (text.length > 6000000) { refuseHuge(url, label); return; }
  } catch (e) {
    if (e && e.message === "too-large") { refuseHuge(url, label); return; }
    // Pode ser um stream direto que o fetch não lê (CORS) — tenta tocar.
    if (/\.m3u8(\?|$)/i.test(url)) { playStream(url, label || t("direct_stream")); return; }
    setStatus(t("read_fail", { e: e.message }), "err");
    return;
  }
  const ms = Math.round(performance.now() - t0);
  const parsed = parseM3U(text, url);
  const hasExtinf = /#EXTINF/.test(text);
  const isHlsManifest = /#EXTM3U/.test(text) && !hasExtinf;
  if (!hasExtinf) {
    if (isHlsManifest || /\.m3u8(\?|$)/i.test(url)) { playStream(url, label || t("direct_stream")); return; }
    clearPlayer(); setStatus(t("invalid_playlist"), "err");
    return;
  }
  if (parsed.length === 0) {
    setStatus(t("no_channels", { ms }), "warn");
    return;
  }
  channels = parsed.slice(0, 20000); channelShown = 200;
  const httpsCount = channels.filter(c => c.url.startsWith("https:")).length;
  setStatus(t("playlist_ok", { n: channels.length, h: httpsCount, ms }), "ok");
  $("#now-title").textContent = label || t("playlist_loaded");
  $("#now-sub").textContent = url;
  buildGroups(); renderChannels();
  $("#channels-panel").hidden = false;
  document.querySelector(".player-card").scrollIntoView({ behavior: "smooth", block: "start" });
  playAttempts = 0;
  const first = channels.find(c => c.url.startsWith("https:")) || channels[0];
  if (first && /\.(mp4|m4v|mkv|mov|avi|webm)(\?|$)/i.test(first.url)) {
    // Filme/ficheiro direto: preparar sem gastar dados nem ficar a carregar.
    currentStream = first.url;
    $("#copy-stream").hidden = false;
    $("#now-title").textContent = first.name;
    $("#now-sub").textContent = first.url;
    resetQuality(t("q_single"));
    setStatus(t("press_play_file"), "warn");
    renderChannels();
    video.controls = true;
    video.preload = "metadata";
    video.src = first.url;
    video.onplaying = () => setStatus(t("watching") + first.name, "ok");
    video.onwaiting = () => setStatus(t("buffering"), "warn");
  } else if (first) playChannel(first);
}

function buildGroups() {
  const sel = $("#group-filter");
  const groups = [...new Set(channels.map(c => c.group).filter(Boolean))].sort();
  sel.innerHTML = `<option value="">${t("all_groups")}</option>` + groups.map(g => `<option>${esc(g)}</option>`).join("");
}
function filteredChannels() {
  const q = $("#channel-search").value.trim().toLowerCase();
  const g = $("#group-filter").value;
  return channels.filter(c =>
    (!$("#only-https").checked || c.url.startsWith("https:")) &&
    (!$("#only-favs").checked || favs.has(c.url)) &&
    (!g || c.group === g) &&
    (!q || (c.name + " " + c.group).toLowerCase().includes(q)));
}
let channelPage = 0;
function renderChannels() {
  const list = filteredChannels();
  $("#channel-count").textContent = list.length.toLocaleString("pt-PT");
  const searching = $("#channel-search").value.trim().length > 0;
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  if (channelPage >= totalPages) channelPage = totalPages - 1;
  if (channelPage < 0) channelPage = 0;
  const visible = searching
    ? list.slice(channelPage * pageSize, channelPage * pageSize + pageSize)
    : list.slice(0, channelShown);
  const pager = $("#channel-pager");
  pager.hidden = !(searching && list.length > pageSize);
  if (!pager.hidden) {
    $("#pager-info").textContent = t("page_info", { p: channelPage + 1, n: totalPages });
    $("#pager-prev").disabled = channelPage === 0;
    $("#pager-next").disabled = channelPage >= totalPages - 1;
  }
  const ul = $("#channel-list"); ul.innerHTML = "";
  const frag = document.createDocumentFragment();
  for (const c of visible) {
    const li = document.createElement("li");
    if (c.url === currentStream) li.className = "playing";
    li.innerHTML =
      (c.logo && isHttp(c.logo)
        ? `<img src="${esc(c.logo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=no-logo>${esc(initials(c.name))}</span>'">`
        : `<span class="no-logo">${esc(initials(c.name))}</span>`) +
      `<div><div class="ch-name">${esc(c.name)}</div>
       <div class="ch-meta">${esc(c.group || t("no_group"))} · ${c.url.startsWith("https:") ? "HTTPS" : "HTTP"}</div></div>
       <button class="fav${favs.has(c.url) ? " on" : ""}" title="${t("favorite")}" aria-label="${t("favorite")}">${favs.has(c.url) ? "★" : "☆"}</button>`;
    li.onclick = () => playChannel(c);
    li.querySelector(".fav").onclick = (e) => {
      e.stopPropagation();
      favs.has(c.url) ? favs.delete(c.url) : favs.add(c.url);
      localStorage.setItem("gitchannels-favs", JSON.stringify([...favs]));
      renderChannels();
    };
    frag.appendChild(li);
  }
  ul.appendChild(frag);
  $("#more-channels").hidden = searching || list.length <= channelShown;
}

/* ---------- Player ---------- */
/* Histórico de canais recentes (persistente no navegador) */
let recents = [];
try { recents = JSON.parse(localStorage.getItem("gitchannels-recent") || "[]"); } catch { recents = []; }
function renderRecents() {
  const panel = $("#recent-panel"), box = $("#recent-list");
  if (!panel || !box) return;
  panel.hidden = !recents.length;
  box.innerHTML = "";
  const frag = document.createDocumentFragment();
  for (const c of recents) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "recent-chip"; b.textContent = c.name; b.title = c.name;
    b.onclick = () => { playChannel(c); $("#player-card").scrollIntoView({ behavior: "smooth", block: "start" }); };
    frag.appendChild(b);
  }
  box.appendChild(frag);
}
function pushRecent(c) {
  recents = [{ name: c.name, url: c.url, group: c.group || "", logo: c.logo || "" },
             ...recents.filter(r => r.url !== c.url)].slice(0, 12);
  try { localStorage.setItem("gitchannels-recent", JSON.stringify(recents)); } catch { /* ignora */ }
  renderRecents();
}
/* Alternância rápida entre canais (botões e setas do teclado) */
function zap(dir) {
  const list = channels.length ? filteredChannels() : recents;
  if (!list.length) return;
  let i = list.findIndex(c => c.url === currentStream);
  i = i < 0 ? 0 : (i + dir + list.length) % list.length;
  playAttempts = 0;
  playChannel(list[i]);
}
function playChannel(c) {
  pushRecent(c);
  $("#now-title").textContent = c.name;
  $("#now-sub").textContent = c.url;
  playStream(c.url, c.name);
  renderChannels();
}

/* ---------- Qualidade ---------- */
const qualitySelect = $("#quality-select"), qualityNote = $("#quality-note");
function resetQuality(note) {
  qualitySelect.innerHTML = `<option value="-1">${t("quality_auto")}</option>`;
  qualitySelect.value = "-1";
  qualitySelect.disabled = true;
  qualityNote.textContent = note || t("quality_note");
}
function setupQuality() {
  if (!hls || !hls.levels || hls.levels.length < 2) {
    resetQuality(t("q_single"));
    return;
  }
  const seen = new Map();
  hls.levels.forEach((lv, i) => {
    const label = lv.height ? lv.height + "p" : Math.round((lv.bitrate || 0) / 1000) + " kbps";
    if (!seen.has(label) || (lv.bitrate || 0) > (hls.levels[seen.get(label)].bitrate || 0)) seen.set(label, i);
  });
  const opts = [...seen.entries()].sort((a, b) =>
    (hls.levels[b[1]].height || 0) - (hls.levels[a[1]].height || 0));
  qualitySelect.innerHTML = `<option value="-1">${t("quality_auto_rec")}</option>` +
    opts.map(([label, i]) => `<option value="${i}">${label}</option>`).join("");
  qualitySelect.value = "-1";
  qualitySelect.disabled = false;
  qualityNote.textContent = t("q_many", { n: opts.length });
}
qualitySelect.addEventListener("change", () => {
  if (!hls) return;
  const v = parseInt(qualitySelect.value, 10);
  hls.currentLevel = v; // -1 = automática
  if (v >= 0 && hls.levels[v]) {
    const lv = hls.levels[v];
    qualityNote.textContent = t("q_fixed", { q: lv.height ? lv.height + "p" : Math.round((lv.bitrate || 0) / 1000) + " kbps" });
  } else {
    qualityNote.textContent = t("q_auto_note");
  }
});

function streamFailed(detail) {
  clearTimeout(playTimer);
  const idx = channels.findIndex(c => c.url === currentStream);
  if (idx >= 0 && playAttempts < 3) {
    const next = channels.slice(idx + 1).find(c => c.url.startsWith("https:"));
    if (next) {
      playAttempts++;
      setStatus(t("trying_next"), "warn");
      playChannel(next);
      return;
    }
  }
  setStatus(t("stream_fail", { d: detail || "sem resposta" }), "err");
}
function playStream(url, title) {
  currentStream = url;
  $("#copy-stream").hidden = false;
  resetQuality();
  clearTimeout(playTimer);
  video.onerror = null;
  if (hls) { hls.destroy(); hls = null; }
  video.removeAttribute("src"); video.load();
  if (url.startsWith("http:") && location.protocol === "https:") {
    setStatus(t("http_blocked"), "warn");
    return;
  }
  setStatus(t("connecting"));
  const tryPlay = () => video.play().catch((e) => {
    if (e && e.name === "AbortError") return; // troca de canal a meio
    video.muted = true;
    video.play().then(() => setStatus(t("muted_autoplay"), "warn"))
      .catch((e2) => { if (!e2 || e2.name !== "AbortError") setStatus(t("press_play"), "warn"); });
  });
  const isDirectFile = /\.(mp4|m4v|mkv|mov|avi|webm|mp3|aac)(\?|$)/i.test(url);
  video.preload = isDirectFile ? "metadata" : "auto";
  let waitChecks = 0;
  const checkStuck = () => {
    if (currentStream !== url || video.readyState >= 2 || video.currentTime > 0) return;
    let bufferedEnd = 0;
    try { if (video.buffered.length) bufferedEnd = video.buffered.end(video.buffered.length - 1); } catch { /* ignora */ }
    if ((bufferedEnd > 0 || video.networkState === 2) && waitChecks < 3) {
      waitChecks++;
      setStatus(t("buffering"), "warn");
      playTimer = setTimeout(checkStuck, 20000);
      return;
    }
    streamFailed("sem resposta");
  };
  playTimer = setTimeout(checkStuck, isDirectFile ? 25000 : 15000);
  video.onwaiting = () => { if (currentStream === url && video.currentTime === 0) setStatus(t("buffering"), "warn"); };
  video.onstalled = video.onwaiting;
  if (/\.m3u8(\?|$)/i.test(url) && window.Hls && Hls.isSupported()) {
    hls = new Hls({
      enableWorker: true,
      abrEwmaDefaultEstimate: 500000,
      capLevelToPlayerSize: true,
      startFragPrefetch: true,
      testBandwidth: false,
      maxBufferLength: 30,
      maxMaxBufferLength: 90,
      maxBufferSize: 60 * 1000 * 1000,
      backBufferLength: 30
    });
    hls.loadSource(url); hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, () => { setupQuality(); tryPlay(); });
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal && currentStream === url) streamFailed(data.details);
    });
  } else {
    if (/\.m3u8(\?|$)/i.test(url))
      resetQuality(t("q_safari"));
    video.src = url; tryPlay();
  }
  video.onplaying = () => {
    clearTimeout(playTimer); playAttempts = 0;
    setStatus(t("watching") + (title || url), "ok");
  };
  video.onerror = () => { if (currentStream === url && video.readyState < 2) streamFailed("erro de leitura"); };
}

/* ---------- Eventos ---------- */
$("#testar").addEventListener("submit", (e) => {
  e.preventDefault();
  const url = $("#custom-url").value.trim();
  if (url) loadPlaylist(url, t("tested_link"));
});
document.querySelector(".suggestion-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-example]");
  if (!b) return;
  $("#custom-url").value = b.dataset.example;
  loadPlaylist(b.dataset.example, b.dataset.name || "");
});
document.querySelectorAll(".filter").forEach(ch => ch.addEventListener("click", () => {
  document.querySelectorAll(".filter").forEach(c => c.classList.remove("active"));
  ch.classList.add("active"); activeFilter = ch.dataset.filter; playlistShown = 60; renderPlaylists();
}));

$("#advanced-toggle").addEventListener("click", () => {
  const panel = $("#advanced-panel"), btn = $("#advanced-toggle");
  const open = panel.hidden;
  panel.hidden = !open;
  $("#channel-tools").hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
  btn.textContent = t(open ? "advanced_close" : "advanced");
});
$("#playlist-search").addEventListener("input", () => { playlistShown = 60; renderPlaylists(); });
$("#more-playlists").addEventListener("click", () => { playlistShown += 60; renderPlaylists(); });
$("#channel-search").addEventListener("input", () => { channelShown = 200; channelPage = 0; renderChannels(); });
$("#group-filter").addEventListener("change", () => { channelPage = 0; renderChannels(); });
$("#only-https").addEventListener("change", () => { channelPage = 0; renderChannels(); });
$("#only-favs").addEventListener("change", () => { channelPage = 0; renderChannels(); });
$("#pager-prev").addEventListener("click", () => { channelPage--; renderChannels(); });
$("#pager-next").addEventListener("click", () => { channelPage++; renderChannels(); });
$("#more-channels").addEventListener("click", () => { channelShown += 200; renderChannels(); });
$("#zap-prev").addEventListener("click", () => zap(-1));
$("#zap-next").addEventListener("click", () => zap(1));
$("#recent-clear").addEventListener("click", () => {
  recents = []; localStorage.removeItem("gitchannels-recent"); renderRecents();
});
$("#playlist-sort").addEventListener("change", () => { playlistShown = 60; renderPlaylists(); });
document.addEventListener("keydown", (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === "ArrowRight") zap(1);
  else if (e.key === "ArrowLeft") zap(-1);
});
renderRecents();
const desktopMq = window.matchMedia("(min-width:700px)");
function placePanels() {
  const channelsPanel = $("#channels-panel"), recentPanel = $("#recent-panel");
  if (!channelsPanel || !recentPanel) return;
  if (desktopMq.matches) {
    $("#side-col").append(channelsPanel, recentPanel);
  } else {
    const ad = document.querySelector('.ad-slot[data-ad="player"]');
    ad.before(channelsPanel, recentPanel);
  }
}
desktopMq.addEventListener("change", placePanels);
placePanels();
$("#copy-stream").addEventListener("click", (e) => copyText(currentStream, e.target));

/* Player encolhe quando fica preso ao topo a deslizar pelos canais */
(() => {
  const sentinel = $("#player-sentinel"), card = $("#player-card");
  if (!sentinel || !card) return;
  const update = () => {
    card.classList.toggle("compact", sentinel.getBoundingClientRect().top < 14);
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();

/* ---------- Downloads do índice ---------- */
async function downloadFile(url, filename) {
  try {
    const blob = await (await fetch(url)).blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { window.open(url, "_blank", "noopener"); }
}
document.querySelectorAll("[data-download]").forEach(b =>
  b.addEventListener("click", () => downloadFile(RAW + b.dataset.download, b.dataset.download)));

/* Excel = arquivo completo: as 6.611 originais, com estado e motivo do arquivo.
   Gerado no navegador a partir do CSV completo guardado no repositório. */
$("#dl-excel").addEventListener("click", async (e) => {
  const btn = e.currentTarget, original = btn.textContent;
  btn.disabled = true; btn.textContent = t("dl_generating");
  try {
    const all = parseCSV(await (await fetch(RAW + "aprovados_geral.csv")).text());
    const auditDead = {"2647": "Sem canais HTTPS (auditoria de 2026-12-25)", "4628": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "4629": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "4630": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "4645": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "4647": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5092": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5104": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5109": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5225": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5226": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5581": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5582": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5750": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5754": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5756": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5767": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "5772": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "6239": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "6241": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "6445": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)", "6447": "Playlist morta (HTTP 404 na auditoria de 2026-12-25)"};
    const withState = all.map(r => {
      const reasons = [];
      if (!((parseFloat(r["Streams HTTPS"]) || 0) > 0)) reasons.push("Sem canais HTTPS (não toca no navegador)");
      if ((parseFloat(r["Tamanho (KB)"]) || 0) > 6000) reasons.push("Playlist muito grande (>6 MB)");
      if (auditDead[r["#"]] && !reasons.includes(auditDead[r["#"]])) reasons.push(auditDead[r["#"]]);
      return { ...r, Estado: reasons.length ? "Arquivada" : "No site", "Motivo do arquivo": reasons.join("; ") };
    });
    if (!window.XLSX) await new Promise((res, rej) => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
      sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(withState), `Todas (${withState.length})`);
    XLSX.utils.book_append_sheet(wb,
      XLSX.utils.json_to_sheet(withState.filter(r => r.Estado === "Arquivada")),
      `Arquivadas (${withState.filter(r => r.Estado === "Arquivada").length})`);
    XLSX.utils.book_append_sheet(wb,
      XLSX.utils.json_to_sheet(withState.filter(r => r.Estado === "No site")),
      `No site (${withState.filter(r => r.Estado === "No site").length})`);
    XLSX.writeFile(wb, "gitchannels-arquivo-completo.xlsx", { compression: true });
  } catch (err) { alert(t("dl_fail")); }
  btn.disabled = false; btn.textContent = original;
});

applyLang();
loadIndex();
