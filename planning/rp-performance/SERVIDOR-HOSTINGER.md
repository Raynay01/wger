# ALMOVA ligado o tempo todo: servidor na Hostinger

Servidor pago pequeno, no Brasil, sem CNPJ. Os nomes das telas da Hostinger
podem mudar um pouco; se algo estiver diferente, mande um print (sem senhas).

## 1. Contratar (10 min)

1. Em **hostinger.com.br**, abra **VPS** e escolha o plano **KVM 2** (2 núcleos,
   8 GB de memória, 100 GB de disco). O KVM 1 (4 GB) fica no limite para o
   ALMOVA: o antivírus chega a 1,9 GB na atualização diária.
2. Período: o anual sai mais barato por mês, mas é cobrado de uma vez; o mensal
   custa mais. Confira o total na tela de pagamento. Há 30 dias para pedir o
   dinheiro de volta.
3. **Não** acrescente domínio, e-mail ou backup extra: o ALMOVA já tem backup, e
   o endereço pode ser o DuckDNS (grátis) no começo.

## 2. Configurar o servidor (5 min)

No painel da Hostinger (hPanel), ao configurar a VPS:

- **Local do servidor:** **Brasil (São Paulo)**, se aparecer na lista. Os dados
  de saúde ficam no país.
- **Sistema operacional:** **Ubuntu 24.04**, o "sistema operacional puro", sem
  painel de controle (nada de cPanel, CyberPanel, CloudPanel ou similares).
- **Senha do root:** crie uma senha forte e guarde num gerenciador de senhas.
  Não mande no chat.

Quando a VPS ficar pronta, anote o **endereço IP** (aparece no resumo da VPS).

Se o painel tiver um **firewall** da VPS ligado, libere as portas **22** (SSH),
**80** e **443** (TCP). Se estiver desligado, não precisa mexer.

## 3. Endereço, login com Google e instalação

Siga `HOMOLOGACAO-GRATUITA.md` a partir da seção 3:

- **seção 3:** endereço grátis no DuckDNS, com o IP da Hostinger;
- **seção 4:** ID do cliente Google, com esse endereço nas origens autorizadas;
- **seção 5:** os dois comandos de instalação, com uma diferença na entrada:

```bash
ssh root@IP-DO-SERVIDOR
```

(Ele pede a senha do root do passo 2. No Windows, use o PowerShell.)

Já dentro do servidor, os mesmos dois comandos da seção 5. O script instala o
Docker, abre as portas, gera as senhas, liga o HTTPS e carrega os dados; leva
de 15 a 30 minutos.

## 4. Cadastrar a equipe e conferir os preços (5 min)

Quem recebe as anamneses e aparece nos botões de WhatsApp da página de planos.
No servidor, na pasta do ALMOVA:

```bash
cd ~/almova/extras/docker/almova
```

Um comando por pessoa da equipe (o e-mail é o Gmail com que ela entra no site;
WhatsApp com DDD):

```bash
sudo docker compose exec web python3 manage.py intake-team add seu@gmail.com --name "Seu nome" --whatsapp 14999990000
```

Para ver como está (equipe, planos e descontos):

```bash
sudo docker compose exec web python3 manage.py intake-team list
```

Para mudar um preço (`nutrition`, `training` ou `physio`):

```bash
sudo docker compose exec web python3 manage.py intake-team price physio 180
```

Para tirar alguém da equipe: `intake-team remove email@gmail.com`.

Os 4 planos da página inicial (`nutrition`, `training`, `nutrition-training`,
`physio`) têm título, textos, benefícios e condições editáveis, e podem ser
desligados sem mexer no código:

```bash
sudo docker compose exec web python3 manage.py intake-team option physio --off
```

```bash
sudo docker compose exec web python3 manage.py intake-team option physio --on --conditions "Mensal. Sessões presenciais combinadas à parte."
```

Benefícios vão separados por ponto e vírgula: `--benefits "Avaliação; Programa de exercícios"`.
Também dá para mudar `--title`, `--tagline` e `--description`. Um plano com
o preço de algum serviço desligado some da página sozinho.

Para ler as anamneses no site (`/pro/triagem`), cada pessoa da equipe entra com
esse Gmail e ativa a verificação em duas etapas (Conta > Segurança, com o
Google Authenticator).

## 5. E-mails (Brevo, grátis)

Sem isso o site funciona, mas nenhum e-mail sai (aviso de anamnese, convites).
Crie a conta em brevo.com, gere a chave SMTP e coloque no `homolog.env` do
servidor `ENABLE_EMAIL=True`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`,
`EMAIL_HOST_PASSWORD` e `FROM_EMAIL` (o remetente que o Brevo validou). Depois:

```bash
sudo docker compose up -d
```

## 6. Pagamento com Mercado Pago (Pix e cartão)

Desligado até as duas chaves estarem no servidor. O cartão é digitado na
página do Mercado Pago: o ALMOVA nunca vê o número.

1. Crie a conta em **mercadopago.com.br** (pessoa física serve) e ative a
   verificação em duas etapas da conta.
2. Abra **mercadopago.com.br/developers/panel/app** > **Criar aplicação**:
   nome `ALMOVA`, produto **Pagamentos online**, integração **Checkout Pro**.
3. Na aplicação, em **Credenciais de teste**, copie o **Access Token**.
   Comece pelo de teste: nada é cobrado de verdade.
4. Em **Webhooks** > **Configurar notificações**:
   - URL: `https://almova.tech/api/v2/payment-notice/` (a mesma em teste e em produção)
   - Evento: **Pagamentos**
   - Salve e copie a **assinatura secreta** que aparece.
5. No servidor, abra o arquivo de configuração:

   ```bash
   cd ~/almova/extras/docker/almova && nano homolog.env
   ```

   Preencha as duas linhas (no fim do arquivo) e salve com Ctrl+O, Enter, Ctrl+X:

   ```text
   MERCADOPAGO_ACCESS_TOKEN=o Access Token
   MERCADOPAGO_WEBHOOK_SECRET=a assinatura secreta
   ```

   As duas são segredos: não mande no chat nem cole em outro lugar.
6. Aplique:

   ```bash
   sudo docker compose up -d
   ```

7. Teste: em `https://almova.tech/comecar/planos?servicos=physio`, com login,
   aparece **Pagar com Mercado Pago**. Com o Access Token de teste, pague com
   um dos **cartões de teste** do Mercado Pago (painel de desenvolvedor >
   Cartões de teste). Ao voltar, a página mostra "Pagamento aprovado" e a
   equipe recebe o e-mail (com o Brevo ligado).
8. Para cobrar de verdade: troque o Access Token pelo de **Credenciais de
   produção** no `homolog.env` e rode o passo 6 de novo.

Estornos e contestações são feitos no painel do Mercado Pago; o ALMOVA
atualiza o status sozinho pelo aviso. Com sinais de alerta na anamnese
(fisioterapia), o botão de pagar não aparece para aquele serviço: a equipe
conversa com a pessoa antes.

## 7. Depois

- Me mande o **endereço** (ex.: `almova.duckdns.org`): eu gero o APK do Android
  apontando para ele, publico no GitHub e te passo um comando para colocá-lo
  no site. A partir daí, pacientes e profissionais baixam o app em
  `https://almova.duckdns.org/baixar`: no Android, o APK; no iPhone, o passo a
  passo para instalar o site como app.
- Antes de pacientes de verdade: a fase 2 de `O-QUE-FALTA.md` (advogado,
  backup com a chave guardada por você, domínio próprio).
