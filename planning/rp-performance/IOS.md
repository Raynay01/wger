# ALMOVA no iPhone: plano

Ordem combinada: primeiro o APK no Android, depois o iPhone. Até lá, quem tem
iPhone usa o site instalado como app (Safari > Compartilhar > Adicionar à Tela
de Início), que já funciona e não custa nada.

## O que a Apple exige

| Item | Custo | Observação |
|---|---|---|
| Apple Developer Program | US$ 99 por ano | pode ser pessoa física (sem CNPJ); como empresa, pede o D-U-N-S. Sem ele não há como instalar o app no iPhone de outras pessoas. |
| Um Mac com Xcode para construir | R$ 0 | não precisa comprar: a construção roda nos Macs do GitHub Actions, gratuitos em repositório público (o fork do app) |
| Revisão da Apple | R$ 0 | para o TestFlight (testadores) e para a App Store; leva de 1 a alguns dias |

## Caminho

1. **Testadores (TestFlight):** a Apple distribui o app de teste para até
   10.000 pessoas por convite (e-mail ou link). É o equivalente ao APK do
   Android. A primeira versão para testadores externos passa por uma revisão
   curta.
2. **App Store:** depois dos testes, a mesma versão vai para a loja.

## O que eu faço no app (já identificado)

- Identificador e nome: hoje ainda são os do wger (`de.wger.flutter.community`,
  "wger"); passam a `br.com.almova.app` e "ALMOVA".
- Ícone do iPhone: ainda é o do wger; troca pelo do ALMOVA.
- Apple Saúde: desligar na primeira versão, como o Health Connect no Android
  (permissão e textos saem do app), para a revisão ficar mais simples.
- Avisos no celular: o Firebase já preparado funciona no iPhone com uma chave
  da Apple (APNs), criada na conta de desenvolvedor.
- Construção assinada no GitHub, como a do Android, com os certificados da
  Apple guardados nos *Secrets* do repositório.
- Formulários da Apple: privacidade do app ("Privacy Nutrition Label") e o
  manifesto de privacidade, com as mesmas respostas do formulário da Play
  Store.

## Ponto de atenção: "Sign in with Apple"

A regra 4.8 da App Store pede que um app que entra com Google (login social)
ofereça também uma opção de login equivalente que proteja a privacidade, e o
"Entrar com a Apple" atende. Como o ALMOVA entra com Google pelo site, o mais
provável é a revisão pedir o "Entrar com a Apple" também. Com a conta de
desenvolvedor, eu acrescento esse login no site (e ele vale para o app pelo
mesmo caminho do Google). Usuário e senha próprios continuam no app.

## O que você faz, quando for a hora

1. Assinar o Apple Developer Program (US$ 99 por ano).
2. Me avisar: eu passo o passo a passo para criar o identificador do app, o
   certificado e a chave de avisos, que vão direto para os *Secrets* do GitHub,
   sem passar pelo chat.
3. Convidar os testadores pelo TestFlight.
