# Gitchannels — Public M3U Playlists

**Gitchannels** é um índice de links M3U/M3U8 públicos e testados
(public IPTV playlist links), compilado a 24 de dezembro de 2026 a partir de playlists M3U/M3U8
publicamente acessíveis, testadas nessa data (HTTP 200, formato válido e
pelo menos uma entrada). São **6611 links aprovados** no total,
sem os links rejeitados no teste.

## Site — testar e assistir

**https://i-am-benjamimjunior.github.io/public-m3u-playlists-gitchannels/**

Player/testador no navegador (código em `docs/`, publicado via GitHub Pages):
procurar playlists do índice, abrir os canais e assistir, ou colar um link
M3U/M3U8 próprio para testar. Streams HTTP, sem CORS ou com proteção
geográfica podem não tocar no navegador.

## Conteúdo

- `data/aprovados_geral.csv` — todos os links aprovados, com origem,
  categoria, número de entradas e nível de confiança registados no teste.
- `data/aprovados_geral.txt` — os mesmos links, um por linha.
- `data/lusofonos_africa.csv` / `.txt` — subconjunto lusófono/África (69)
- `data/ingles_africa.csv` / `.txt` — subconjunto inglês/África (71)
- `data/espanol.csv` / `.txt` — subconjunto espanhol (98)
- `data/francais_afrique.csv` / `.txt` — subconjunto francês/África (26).
- `data/outros_repositorios.csv` / `.txt` — subconjunto fora do iptv-org
  (851 links).
- `data/aprovados_site.csv` / `.txt` — catálogo atual do site (1534 playlists,
  numeradas de 1 a 1534 sem buracos, após a limpeza de 2026-12-25: funil de
  duplicadas/fracas + verificação de saúde semanal no GitHub Actions).
- `data/eliminadas.csv` — 4466 playlists arquivadas nessa limpeza,
  com o motivo de cada uma (reversível; o arquivo completo das 6.611
  originais sai no Excel do site).
- `data/saude.json` — resultado da última verificação de saúde.
- `data/fontes.csv` — contagem de links por repositório/origem.

## Aviso importante

Este repositório é apenas um **índice de links para playlists de terceiros**.
Não aloja, não retransmite e não controla nenhum canal, stream ou playlist
ligada. A inclusão de um link não significa endosso, nem garante que o
conteúdo ligado é legal, autorizado, seguro ou continua disponível.

Cada utilizador é responsável por verificar, na sua jurisdição, se tem
direito de aceder a cada conteúdo, e não deve usar estes links para aceder a
conteúdo pago ou protegido sem autorização do respetivo titular. A maioria
das entradas está classificada no teste como “comunitária aberta — rever
direitos antes de monetizar”; apenas uma parte está marcada como
pública/FTA/oficial.

Titulares de direitos que identifiquem um link que deva ser removido podem
abrir uma issue neste repositório indicando o link concreto; links
confirmados como indevidos serão removidos do índice.

Os links e playlists pertencem aos respetivos projetos de origem
(ver `data/fontes.csv`); este índice não reclama direitos sobre eles.
