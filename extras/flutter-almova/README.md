# App ALMOVA (Android): mudanças sobre o app Flutter do wger

Enquanto o fork `Raynay01/flutter` não existe, as mudanças do app ficam aqui
como patches sobre o app oficial (`wger-project/flutter`, commit `b7b7f25`).
Quando o fork for criado, elas viram commits no branch `almova/app-base` do
fork e esta pasta sai.

## Aplicar

```bash
git clone https://github.com/wger-project/flutter.git almova-app
cd almova-app
git checkout b7b7f25
git checkout -b almova/app-base
git am /caminho/do/wger/extras/flutter-almova/patches/*.patch
```

## O que muda

1. **Galeria pelo endereço com login:** as fotos de progresso ficam no
   armazenamento privado do servidor; o app baixa cada foto por
   `/api/v2/gallery/{id}/file/` com o login (renovado sozinho) em vez do
   endereço público `/media/`.
2. **Marca ALMOVA:** nome ALMOVA no celular e na tela de login; identificador
   Android `br.com.almova.app`, então instala ao lado do app do wger sem
   substituí-lo. O servidor padrão do login vem da construção:
   `--dart-define=ALMOVA_SERVER=https://<endereço do servidor>`.
3. **Cartão "Acompanhamento" na tela inicial:** mostra os profissionais que
   acompanham o paciente (treino, fisioterapia, nutrição) e o próximo
   atendimento. Some quando ninguém acompanha, sem internet ou num servidor
   sem o ALMOVA. Dá para esconder nas configurações do painel, como os outros.
4. **Mensagens:** tocar num profissional no cartão abre a conversa daquele
   acompanhamento. Mostra o histórico, as fotos (baixadas com o login) e
   toca os vídeos; envia texto, foto ou vídeo (câmera ou galeria, até 50 MB)
   enquanto o acompanhamento está aberto e marca como lidas as mensagens do
   profissional. O vídeo recebido é baixado com o login para um arquivo
   temporário, apagado ao fechar o vídeo.
5. **Agenda:** tocar no próximo atendimento abre as próximas consultas (data,
   tipo, profissional, duração, local e observações). Dá para cancelar, com
   confirmação; o profissional é avisado.
6. **Sem relato público de erro:** o app do wger oferecia abrir um relato no
   GitHub público com os registros do app, que podem citar dados de saúde.
   No ALMOVA isso está desligado; copiar os registros continua, para mandar
   ao suporte em particular.
7. **Login pelo navegador volta por `almova://`:** com `wger://`, o app do
   wger no mesmo celular poderia receber o token. O servidor manda o esquema
   de `APP_AUTH_SCHEME` (`almova` em produção).
8. **Textos com ALMOVA:** em inglês e português, o app fala ALMOVA onde
   falava wger (login, servidor, avisos). O "Sobre" mantém o crédito ao wger.
9. **Convites:** os convites pendentes aparecem no cartão "Acompanhamento",
   com o texto de consentimento do site. "Aceitar e autorizar" registra o
   consentimento no servidor; "Recusar" encerra o convite.
10. **Fisioterapia de hoje:** para quem tem fisioterapeuta, o cartão abre os
    exercícios do protocolo do dia (séries, repetições, carga, onde fazer,
    instruções e vídeo) com "Marcar como feito", e o registro de dor de 0 a 10
    no momento que o fisioterapeuta pediu. A dor alimenta os alertas dele.
11. **Ícone, logos e tela de abertura provisórios:** a marca do site (A
    azul-marinho sobre quadrado verde-neon) no ícone do Android, no ícone de
    notificação, no login, no "Sobre" e na abertura. Trocar pelo logotipo
    oficial quando existir (o ícone do iOS ainda é o do wger).
12. **Privacidade e exclusão da conta:** nas configurações, "Privacidade e seus
    dados" pede a exclusão da conta (digitando EXCLUIR), permite desistir e
    lista os pedidos; "Baixar meus dados" abre a página do site. A Play Store
    exige a exclusão dentro do app.
13. **Alimentação do dia:** para quem tem nutricionista, o cartão abre as
    calorias e os macronutrientes contra as metas, a água (+200/+300/+500 ml)
    e as refeições do plano com "Segui" (lança os itens no diário),
    "Segui parcialmente" e "Não segui".
14. **Compartilhamento:** no cartão, um interruptor por profissional e por
    dado (rotina de treino, diário, dor, peso e medidas, observações); a área
    do próprio profissional não aparece. Ligar e desligar fica registrado como
    consentimento no servidor.
15. **Avisos no celular:** depois do login o app pede permissão e registra o
    celular no servidor para os avisos (mensagem nova, consulta marcada,
    mudada ou cancelada, plano publicado). Tocar no aviso abre a conversa ou a
    agenda; um aviso com o app aberto aparece na parte de baixo da tela. Na
    saída da conta o celular é removido antes, para a próxima pessoa no
    aparelho não receber os avisos. Desligado até a construção receber os
    dados do projeto Firebase (veja abaixo).
16. **Sem importação do Health Connect na primeira versão:** a Play Store
    revisa cada permissão de dados de saúde com um formulário próprio. O app
    não declara mais essas permissões e as configurações não mostram a
    importação de balança e relógio. Para devolver: reverter este patch (ou
    ligar `HEALTH_CONNECT` em `lib/core/consts.dart` e recolocar as entradas
    do manifesto).
17. **Agenda mais legível:** o botão "Cancelar atendimento" fica abaixo dos
    dados da consulta; ao lado deles, ocupava metade da largura do celular.
18. **Página da Play Store em português:** nome, descrições e cinco capturas
    de tela do ALMOVA (fisioterapia, alimentação, conversa, agenda e
    compartilhamento) em `fastlane/metadata/android/pt-BR`. Para gerar de
    novo, sem emulador: `flutter test test/screenshots/almova_store_screenshots.dart`.
    O app guarda essas imagens no Git LFS, que o patch não carrega: depois do
    `git am`, copie as de `play-store/` desta pasta por cima dos arquivos de
    `phoneScreenshots/` (ou gere de novo) e faça o commit com o `git lfs`
    instalado.
19. **Cores do ALMOVA:** o azul-marinho e o verde-neon do site e do ícone no
    lugar do azul e do vermelho do wger. O verde entra como tom de base: puro,
    não dá para ler como texto sobre o branco, então o app usa uma variação
    legível dele (contraste conferido em teste, no tema claro e no escuro).
20. **Construção assinada no GitHub:** a ação "ALMOVA Android" do fork gera o
    `.aab` da Play Store e os APKs, assinados com a chave de envio guardada nos
    *Secrets* do repositório (passo a passo em
    `planning/rp-performance/O-QUE-FALTA.md`, passos 15 e 16).
21. **Entrar com a conta Google:** as contas do ALMOVA são criadas no site com
    Google e não têm senha. O botão "Entrar com a conta Google", no alto da
    tela de login, abre o site; depois do login lá, a pessoa confirma e o site
    devolve ao app um login próprio (servidor: `POST /api/v2/care/app-handoff/`,
    página `/user/app-auth/` do site). Usuário e senha continuam embaixo. Um
    APK de release sem `--dart-define=ALMOVA_SERVER=https://...` não é mais
    construído: o login cairia no servidor do wger.
22. **Começar pelo app:** na tela de login, "Ainda não é paciente? Comece
    aqui" abre `/comecar` do site, onde a pessoa escolhe nutrição, treino e/ou
    fisioterapia e responde a anamnese.
23. **Escolha de planos na primeira abertura:** sem conta, o app abre nos 4
    planos do servidor (nutrição, treinamento, nutrição + treinamento,
    fisioterapia), com preço e detalhes vindos de `/api/v2/intake-options/`.
    "Continuar" abre a anamnese desses serviços no site; "Já tenho conta" leva
    ao login, que passa a ser a tela inicial. O "Comece aqui" do login abre
    essa tela.

Imagens da loja em `play-store/`: as capturas de tela, o ícone de 512 × 512 e a
imagem de destaque de 1024 × 500. O ícone e o destaque são provisórios, feitos
com o "A" do ícone do app; com o logotipo oficial, rode de novo
`node extras/flutter-almova/play-store/gerar-imagens.mjs`.

## Construir o APK

Flutter 3.47.9 e o SDK do Android (plataforma `android-37.0`, build-tools
37.0.0, NDK 28.2.13676358).

```bash
flutter build apk --release --split-per-abi \
  --dart-define=ALMOVA_SERVER=https://<endereço do servidor>
```

Com os avisos no celular, acrescente os dados do app Android do projeto
Firebase (no console: Configurações do projeto > Seus apps, app com o pacote
`br.com.almova.app`; são identificadores públicos, não senhas):

```bash
  --dart-define=FCM_API_KEY=<apiKey> \
  --dart-define=FCM_APP_ID=<mobilesdk_app_id> \
  --dart-define=FCM_SENDER_ID=<project_number> \
  --dart-define=FCM_PROJECT_ID=<project_id>
```

O servidor envia com a conta de serviço do mesmo projeto
(`extras/docker/almova/README.md`, "Celular (push)").

Para a Play Store, o pacote é o `.aab` (cerca de 104 MB com todos os
processadores; a loja entrega a cada celular só a parte dele):

```bash
flutter build appbundle --release --dart-define=ALMOVA_SERVER=https://<endereço do servidor>
```

A chave de assinatura fica em `fastlane/metadata/envfiles/key.properties`
(fora do Git). Para publicar na Play Store é preciso a chave definitiva do
ALMOVA, guardada fora do repositório.

## Verificação

- `flutter analyze` sem problemas; os testes do app passam (2.187 no app oficial, mais os do ALMOVA).
- Contra o servidor local: o código do app entrou, enviou uma foto, baixou a
  mesma foto byte a byte; outra conta foi recusada; a foto ficou só na pasta
  privada.
- Contra o servidor local: o cartão achou a fisioterapeuta e o próximo
  retorno; a conversa recebeu a mensagem com foto (a mesma foto, byte a byte),
  enviou uma resposta com acentos e marcou a mensagem da profissional como lida.
- APK de teste (`app-arm64-v8a-release.apk`, 38,2 MB): identificador
  `br.com.almova.app`, nome ALMOVA, assinado com uma chave de teste. Não foi
  aberto num celular: este ambiente não tem emulador Android.
