// End-to-end walk through the web app with real Django and Next.js servers.
//
// Needs: Django on KINUTRI_API_URL (local_dev settings, sample fixtures loaded),
// the web app on KINUTRI_WEB_URL with KINUTRI_DEV_LOGIN=1, and Playwright.
// Users are created fresh for every run through manage.py.
// Payments go to a fake Mercado Pago started here: run Django with
// MERCADOPAGO_API_URL=http://127.0.0.1:8199 MERCADOPAGO_ACCESS_TOKEN=TEST-e2e
// MERCADOPAGO_WEBHOOK_SECRET=e2e-secret.

import { execFileSync, execSync } from 'node:child_process';
import crypto from 'node:crypto';
import { mkdirSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const WEB = process.env.KINUTRI_WEB_URL || 'http://127.0.0.1:3000';
const shots = path.join(here, 'screenshots');
mkdirSync(shots, { recursive: true });

const run = Date.now().toString(36);
const users = {
  bruno: `bruno_${run}`,
  carla: `carla_${run}`,
  ana: `ana_${run}`,
  dani: `dani_${run}`,
};
const PASSWORD = 'senha-forte-123';

// Django shell code, on the local dev server or, with KINUTRI_MANAGE (e.g.
// "docker compose exec -T web python3 manage.py"), on the staging stack
function manageShell(code) {
  if (process.env.KINUTRI_MANAGE) {
    execFileSync('sh', ['-c', `${process.env.KINUTRI_MANAGE} shell`], { input: code, stdio: ['pipe', 'ignore', 'inherit'] });
    return;
  }
  execFileSync('uv', ['run', './manage.py', 'shell', '-c', code], {
    cwd: repo,
    env: { ...process.env, DJANGO_SETTINGS_MODULE: 'settings.local_dev' },
    stdio: 'ignore',
  });
}

manageShell(
  `from django.contrib.auth.models import User\nfor u in ${JSON.stringify(Object.values(users))}:\n    User.objects.create_user(u, f'{u}@example.com', '${PASSWORD}', first_name=u.split('_')[0].title())`,
);

// A free video of the public library (wger.de); before any page caches the library
manageShell(
  "from django.core.files.base import ContentFile\nfrom wger.exercises.models import Exercise, ExerciseVideo\n" +
    "exercise = Exercise.objects.filter(translations__name__icontains='bench press').first()\n" +
    "video = ExerciseVideo(exercise=exercise, license_author='E2E Autor', size=1, width=1, height=1, duration=1, codec='h264', codec_long='h264')\n" +
    "video.video.save('supino.mp4', ContentFile(b'\\x00\\x00\\x00\\x18ftypmp42' + bytes(64)))",);

let step = 0;
function log(message) {
  step += 1;
  console.log(`${String(step).padStart(2, '0')}. ${message}`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Falhou: ${message}`);
  }
}

// Fake Mercado Pago API: a checkout per preference, its payment approved at the price fixed
const MP_SECRET = process.env.MERCADOPAGO_WEBHOOK_SECRET || 'e2e-secret';
const preferences = {};
const mpServer = http.createServer((request, response) => {
  let body = '';
  request.on('data', chunk => (body += chunk));
  request.on('end', () => {
    const reply = data => {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(data));
    };
    if (request.method === 'POST' && request.url === '/checkout/preferences') {
      const preference = JSON.parse(body);
      preferences[preference.external_reference] = preference;
      return reply({ id: `pref-${preference.external_reference}`, init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=e2e', sandbox_init_point: 'https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=e2e' });
    }
    const match = request.url.match(/^\/v1\/payments\/(\d+)$/);
    const preference = Object.values(preferences).at(-1);
    if (match && preference) {
      return reply({ status: 'approved', external_reference: preference.external_reference, transaction_amount: preference.items[0].unit_price, currency_id: 'BRL', payment_type_id: 'pix' });
    }
    response.writeHead(404);
    response.end();
  });
});
await new Promise(resolve => mpServer.listen(8199, '127.0.0.1', resolve));

function mpSignature(id, requestId) {
  const ts = Date.now();
  const v1 = crypto.createHmac('sha256', MP_SECRET).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex');
  return `ts=${ts},v1=${v1}`;
}

const browser = await playwright.chromium.launch();
const errors = [];

// Script errors and Content Security Policy violations fail the run
function watch(page, name) {
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  page.on('console', message => {
    if (message.type() === 'error' && /Content Security Policy|Refused to/.test(message.text())) {
      errors.push(`${name}: ${message.text()}`);
    }
  });
}

// Two-step verification (RFC 6238, as the authenticator apps): secret of each professional
const totpSecrets = {};

function totp(secret, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of secret.replace(/=+$/, '')) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  }
  const key = Buffer.from(bits.match(/.{8}/g).map(byte => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const hmac = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

// A code is accepted once: wait for the next one when the current was just used
const usedCodes = new Set();
async function freshCode(name) {
  for (;;) {
    const code = totp(totpSecrets[name]);
    if (!usedCodes.has(`${name}:${code}`)) {
      usedCodes.add(`${name}:${code}`);
      return code;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

async function enableMfa(page, name) {
  await page.goto(`${WEB}/conta/seguranca`);
  totpSecrets[name] = (await page.getByLabel('Chave do autenticador').textContent()).trim();
  await page.getByLabel('Código do aplicativo').fill(await freshCode(name));
  await page.getByLabel(/Senha da conta/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Ativar' }).click();
  await page.getByText('Pronto: a verificação em duas etapas está ativada.').waitFor();
}

async function session(name, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const page = await context.newPage();
  watch(page, name);
  await page.goto(`${WEB}/entrar`);
  if (!(await page.locator('input[name=username]').isVisible())) {
    await page.getByText('Acesso de desenvolvimento').click();
  }
  await page.fill('input[name=username]', users[name]);
  await page.fill('input[name=password]', PASSWORD);
  await page.click('form[action="/api/auth/password"] button[type=submit]');
  await page.waitForURL(/\/(app|inicio|pro|entrar\/codigo)/);
  if (page.url().includes('/entrar/codigo')) {
    await page.getByLabel('Código').fill(await freshCode(name));
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.waitForURL(/\/(app|inicio|pro)/);
  }
  // The app stores the browser's timezone in the profile on the first page
  if (!page.url().includes('/inicio')) {
    for (let i = 0; i < 50 && !(await context.cookies()).some(c => c.name === 'kn_tz'); i++) {
      await page.waitForTimeout(200);
    }
  }
  return page;
}

async function pick(page, label, term, scope = page) {
  const input = scope.getByLabel(label, { exact: true });
  await input.fill(term);
  const option = scope.getByRole('option').first();
  await option.waitFor({ timeout: 15000 });
  await option.locator('button').click();
}

async function shot(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true, caret: 'initial' });
}

try {
  // The legal pages the stores link to open without a login
  {
    const visitor = await browser.newPage({ locale: 'pt-BR' });
    watch(visitor, 'visitante');
    for (const [url, heading] of [
      ['/privacidade', 'Política de privacidade'],
      ['/termos', 'Termos de uso'],
      ['/excluir-conta', 'Como excluir a sua conta'],
    ]) {
      const response = await visitor.goto(`${WEB}${url}`);
      assert(response.status() === 200 && new URL(visitor.url()).pathname === url, `${url} sem login`);
      await visitor.getByRole('heading', { level: 1, name: heading }).waitFor();
    }
    await visitor.goto(`${WEB}/entrar`);
    await visitor.getByRole('link', { name: 'política de privacidade' }).click();
    await visitor.waitForURL(`${WEB}/privacidade`);
    await visitor.close();
    log('Política de privacidade, termos de uso e exclusão da conta abrem sem login, com link na entrada');
  }

  // Where people get the app, without a store
  {
    const phone = await browser.newContext({ ...playwright.devices['iPhone 13'], locale: 'pt-BR' });
    const page = await phone.newPage();
    watch(page, 'baixar');
    const response = await page.goto(`${WEB}/baixar`);
    assert(response.status() === 200, '/baixar sem login');
    const sections = await page.locator('section h2').allInnerTexts();
    assert(sections[0] === 'iPhone', `no iPhone, o passo a passo do iPhone primeiro: ${sections}`);
    await page.getByText('Adicionar à Tela de Início').first().waitFor();
    await phone.close();
    log('A página "Baixar o app" abre sem login e, no iPhone, mostra primeiro como instalar pelo Safari');
  }

  // A new person picks the services and goes to the intake, logging in on the way
  {
    const phone = await browser.newContext({ ...playwright.devices['Pixel 7'], locale: 'pt-BR' });
    const page = await phone.newPage();
    watch(page, 'comecar');
    await page.goto(`${WEB}/`);
    // The download button is on the first screen, without scrolling
    const download = page.locator('a, button').filter({ hasText: /Baixar o app|Instalar o app/ }).first();
    const box = await download.boundingBox();
    const height = page.viewportSize().height;
    assert(box && box.y + box.height <= height, `"Baixar o app" na primeira tela: ${JSON.stringify(box)}`);
    assert((await page.locator('a[href*="play.google.com"], a[href*="apps.apple.com"]').count()) === 0, 'sem links de loja');
    await page.locator('a[href="/comecar?plano=physio"]').click();
    await page.waitForURL(/\/comecar\?plano=physio/);
    const physio = page.getByRole('radio', { name: /Fisioterapia e Reabilitação/ });
    assert((await physio.getAttribute('aria-checked')) === 'true', 'o plano escolhido na página inicial vem marcado');
    await page.getByText('Registro de dor de 0 a 10').first().waitFor();
    await page.getByRole('radio', { name: /Nutrição \+ Treinamento/ }).click();
    await page.getByRole('button', { name: 'Continuar com Nutrição + Treinamento' }).waitFor();
    await physio.click();
    await page.getByRole('button', { name: 'Continuar com Fisioterapia e Reabilitação' }).click();
    await page.waitForURL(/\/entrar\?next=/);
    if (!(await page.locator('input[name=username]').isVisible())) {
      await page.getByText('Acesso de desenvolvimento').click();
    }
    await page.fill('input[name=username]', users.dani);
    await page.fill('input[name=password]', PASSWORD);
    await page.click('form[action="/api/auth/password"] button[type=submit]');
    await page.waitForURL(/\/comecar\/anamnese\?servicos=physio/);
    await page.getByText(/^Etapa 1 de \d+/).waitFor();
    // A required question blocks the next step
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByText('Responda para continuar.').first().waitFor();
    await page.getByLabel('WhatsApp para contato').fill('14 99999-0000');
    await page.getByText('Salvo', { exact: true }).waitFor();
    await page.reload();
    assert((await page.getByLabel('WhatsApp para contato').inputValue()) === '14 99999-0000', 'a resposta ficou salva');
    await shot(page, '00-anamnese');

    const plans = await (await browser.newContext()).newPage();
    watch(plans, 'planos');
    await plans.goto(`${WEB}/comecar/planos?servicos=physio`);
    await plans.getByText('R$ 180,00').first().waitFor();
    await plans.context().close();

    // Paying the plan: Mercado Pago's page, its signed notice and the way back
    await page.goto(`${WEB}/comecar/planos?servicos=nutrition`);
    // Test credentials (TEST-) pay on the sandbox page
    await page.route(/^https:\/\/(www|sandbox)\.mercadopago\.com\.br\//, route =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Mercado Pago (teste)</h1>' }),
    );
    await page.getByRole('button', { name: 'Pagar com Mercado Pago' }).click();
    await page.getByText('Mercado Pago (teste)').waitFor();
    const reference = Object.keys(preferences).at(-1);
    assert(preferences[reference].items[0].unit_price === 199, `o preço é o do servidor: ${JSON.stringify(preferences[reference].items)}`);

    // The provider id is unique per run, as Mercado Pago ids are
    const mpId = String(parseInt(run, 36));
    const api = process.env.KINUTRI_API_URL || 'http://127.0.0.1:8100';
    const forged = await fetch(`${api}/api/v2/payment-notice/?data.id=${mpId}&type=payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signature': 'ts=1,v1=0', 'x-request-id': 'e2e' },
      body: JSON.stringify({ type: 'payment', data: { id: mpId } }),
    });
    assert(forged.status === 401, `aviso sem assinatura recusado: ${forged.status}`);
    const notice = await fetch(`${api}/api/v2/payment-notice/?data.id=${mpId}&type=payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signature': mpSignature(mpId, 'e2e-1'), 'x-request-id': 'e2e-1' },
      body: JSON.stringify({ type: 'payment', data: { id: mpId } }),
    });
    assert(notice.status === 200, `aviso assinado aceito: ${notice.status}`);
    await page.goto(`${WEB}/pagamento?id=${reference}&payment_id=${mpId}&status=approved`);
    await page.getByText('Pagamento aprovado!').waitFor();
    await shot(page, '00-pagamento');
    await phone.close();
    log('Pagamento: o Mercado Pago recebe o preço do servidor, o aviso sem assinatura é recusado, o assinado aprova, e a volta mostra "Pagamento aprovado"');
    log('Página inicial com "Baixar o app" na primeira tela; Começar: escolhe o plano de fisioterapia, entra e volta para a anamnese, que bloqueia sem as obrigatórias e salva sozinha; planos sem login');
  }

  // The site installs as an app and shows its own page without a connection
  {
    const phone = await browser.newContext({ ...playwright.devices['Pixel 7'], locale: 'pt-BR' });
    const page = await phone.newPage();
    watch(page, 'celular');
    await page.goto(`${WEB}/entrar`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Chrome's own installability check answers "no errors" headless, even
    // without a manifest: these are its criteria, checked one by one
    const manifest = await page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
      if (!href) {
        return null;
      }
      const data = await (await fetch(href)).json();
      const icons = await Promise.all(
        (data.icons ?? []).map(async icon => ({ ...icon, ok: (await fetch(icon.src)).ok })),
      );
      return { ...data, icons };
    });
    const icon = (sizes, purpose) => manifest?.icons.some(i => i.sizes === sizes && i.purpose === purpose && i.ok);
    assert(
      manifest?.name && manifest.display === 'standalone' && manifest.start_url === '/inicio' &&
        icon('192x192', 'any') && icon('512x512', 'any') && icon('512x512', 'maskable'),
      `manifesto para instalar: ${JSON.stringify(manifest)}`,
    );
    const cached = await page.evaluate(async () => {
      const paths = [];
      for (const key of await caches.keys()) {
        for (const request of await (await caches.open(key)).keys()) paths.push(new URL(request.url).pathname);
      }
      return paths.sort();
    });
    assert(
      JSON.stringify(cached) === JSON.stringify(['/icon-192.png', '/offline.css', '/offline.html']),
      `só a página sem conexão fica no celular: ${cached}`,
    );
    await phone.setOffline(true);
    await page.goto(`${WEB}/inicio`).catch(() => {});
    await page.getByRole('heading', { name: 'Sem conexão' }).waitFor();
    await phone.close();
    log('O site instala como app no celular e, sem internet, mostra a página "Sem conexão" (nada pessoal guardado)');
  }

  // Professionals set up their organization and council registrations
  const bruno = await session('bruno');
  await bruno.goto(`${WEB}/pro/configurar`);
  await bruno.getByLabel('Nome (seu nome profissional ou da clínica)').fill('Bruno Nutrição e Treino');
  await bruno.getByRole('button', { name: 'Criar organização' }).click();
  await bruno.getByText('Bruno Nutrição e Treino').waitFor();
  // The CREF number is optional: Bruno leaves it out
  for (const [discipline, number, region, shown] of [
    ['nutrition', '12345', 'SP', 'CRN 12345/SP'],
    ['training', '', '', 'CREF não informado'],
  ]) {
    await bruno.locator('select[name=discipline]').selectOption(discipline);
    await bruno.getByLabel('Número do registro').fill(number);
    await bruno.locator('select[name=region]').selectOption(region);
    await bruno.getByRole('button', { name: 'Adicionar' }).click();
    await bruno.getByText(shown).waitFor();
  }
  await shot(bruno, '01-configuracoes');
  log('Bruno criou a organização e registrou o CRN e o CREF sem número');

  // A professional account sees no patient data before two-step verification
  await bruno.goto(`${WEB}/pro`);
  await bruno.waitForURL(/\/conta\/seguranca/);
  await bruno.getByText('Contas de profissionais precisam da verificação em duas etapas').waitFor();
  await shot(bruno, '01b-seguranca');
  await enableMfa(bruno, 'bruno');
  const recovery = await bruno.getByRole('list', { name: 'Códigos de recuperação' }).locator('li').count();
  assert(recovery >= 10, `códigos de recuperação (${recovery})`);
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('heading', { name: 'Pacientes', exact: true }).waitFor();
  log('Bruno ativou a verificação em duas etapas (QR code e códigos de recuperação) e entrou na área profissional');

  const carla = await session('carla');
  await carla.goto(`${WEB}/pro/configurar`);
  await carla.getByLabel('Nome (seu nome profissional ou da clínica)').fill('Clínica Carla Fisio');
  await carla.getByRole('button', { name: 'Criar organização' }).click();
  await carla.getByText('Clínica Carla Fisio').waitFor();
  await carla.locator('select[name=discipline]').selectOption('physio');
  await carla.locator('select[name=region]').selectOption('SP');
  await carla.getByRole('button', { name: 'Adicionar' }).click();
  await carla.waitForURL(/erro=/);
  await carla.locator('select[name=discipline]').selectOption('physio');
  await carla.getByLabel('Número do registro').fill('55555-F');
  await carla.locator('select[name=region]').selectOption('SP');
  await carla.getByRole('button', { name: 'Adicionar' }).click();
  await carla.getByText('CREFITO 55555-F/SP').waitFor();
  await enableMfa(carla, 'carla');
  log('Carla criou a clínica registrou o CREFITO e ativou a verificação em duas etapas');

  // Foods added by the nutritionist, shared with everyone
  await bruno.goto(`${WEB}/pro/alimentos`);
  await bruno.getByLabel('Nome', { exact: true }).fill(`Pão de queijo da casa ${run}`);
  for (const [label, value] of [['Energia (kcal)', '363'], ['Proteínas (g)', '5,1'], ['Carboidratos (g)', '34,2'], ['Gorduras (g)', '24,6']]) {
    await bruno.getByLabel(label).first().fill(value);
  }
  await bruno.getByRole('button', { name: 'Cadastrar alimento' }).click();
  await bruno.getByText('Alimento salvo.').waitFor();
  await pick(bruno, 'Corrigir um alimento existente (opcional)', 'Arroz, tipo 1, cozido');
  await bruno.getByLabel('Nome', { exact: true }).first().fill(`Arroz tipo 1 cozido, corrigido ${run}`);
  await bruno.getByLabel('Energia (kcal)').first().fill('130');
  await bruno.getByRole('button', { name: 'Cadastrar alimento' }).click();
  await bruno.getByText(`Arroz tipo 1 cozido, corrigido ${run}`).waitFor();
  assert(await bruno.getByText('Correção').first().isVisible(), 'correção marcada');
  await shot(bruno, '02b-alimentos');
  log('Bruno cadastrou um alimento novo e corrigiu o arroz da TACO (o original continua igual)');

  // Branded products and barcodes: Open Food Facts is faked in the browser, the barcode lookup is real
  const barcode = `789${String(Date.now()).slice(-10)}`;
  const branded = `Granola E2E ${run}`;
  manageShell(
    'import uuid\nfrom wger.nutrition.models import Ingredient\n' +
      "i = Ingredient.objects.filter(name__startswith='Arroz, tipo 1, cozido').first()\n" +
      `i.pk = None\ni.id = None\ni.uuid = uuid.uuid4()\ni.remote_id = None\ni.code = '${barcode}'\ni.name = '${branded}'\ni.brand = 'Marca E2E'\ni.source_name = 'Open Food Facts'\ni.save()`,
  );
  await bruno.route('**/api/busca/alimentos/marcas**', route =>
    route.fulfill({
      json: [{ code: barcode, name: branded, brand: 'Marca E2E', quantity: '300 g', energy: 410, protein: 9, carbohydrates: 65, fat: 12 }],
    }),
  );
  await bruno.goto(`${WEB}/pro/alimentos`);
  const fix = bruno.getByLabel('Corrigir um alimento existente (opcional)', { exact: true });
  await fix.fill('granola zzz');
  await bruno.getByRole('button', { name: 'Buscar produtos de marca e pratos prontos' }).click();
  await bruno.getByText('Produtos de marca (Open Food Facts)').waitFor();
  assert(await bruno.getByText('Marca E2E · 300 g · 410 kcal').isVisible(), 'marca, embalagem e calorias do produto');
  await bruno.getByRole('option').filter({ hasText: branded }).locator('button').click();
  await bruno.waitForFunction(name => [...document.querySelectorAll('input')].some(i => i.value === name), branded);
  await fix.fill('');
  await bruno.getByRole('button', { name: '📷 Ler código de barras' }).click();
  const scanner = bruno.getByRole('dialog', { name: 'Ler código de barras' });
  await scanner.getByLabel('Código de barras').fill('0000000000017');
  await scanner.getByRole('button', { name: 'Buscar' }).click();
  await bruno.getByText('Não achei o produto 0000000000017').waitFor({ timeout: 30000 });
  await bruno.getByRole('button', { name: '📷 Ler código de barras' }).click();
  await scanner.getByLabel('Código de barras').fill(barcode);
  await scanner.getByRole('button', { name: 'Buscar' }).click();
  await bruno.waitForFunction(name => [...document.querySelectorAll('input')].some(i => i.value === name), branded);
  assert(!(await scanner.isVisible()), 'leitor fechado depois do código');
  await bruno.unroute('**/api/busca/alimentos/marcas**');
  log('Bruno achou um produto de marca pelo nome e pelo código de barras; código desconhecido avisa para cadastrar');

  // Invitations
  for (const discipline of ['nutrition', 'training']) {
    await bruno.goto(`${WEB}/pro/pacientes/novo`);
    await bruno.getByLabel(/E-mail do paciente/).fill(`${users.ana}@example.com`);
    await bruno.locator('select[name=discipline]').selectOption(discipline);
    await bruno.getByRole('button', { name: 'Convidar por e-mail' }).click();
    await bruno.getByText('Convite criado').waitFor();
  }
  await carla.goto(`${WEB}/pro/pacientes/novo`);
  await carla.getByLabel(/E-mail do paciente/).fill(`${users.ana}@example.com`);
  await carla.getByRole('button', { name: 'Convidar por e-mail' }).click();
  await carla.getByText('Convite criado').waitFor();
  const inviteLink = await carla.getByLabel('Link do convite').inputValue();
  assert(inviteLink.includes('/convite/') && inviteLink.includes('token='), 'link de convite com token');
  log('Convites de nutrição, treino e fisioterapia criados');

  // Nothing is emailed until the professional asks for it
  assert(await carla.getByText('Ainda não enviado').isVisible(), 'convite ainda não enviado');
  await carla.getByRole('button', { name: 'Enviar convite por e-mail' }).click();
  await carla.getByText(/Convite enviado por e-mail para/).waitFor();
  await carla.getByText(/Último envio:/).waitFor();
  await carla.getByRole('button', { name: 'Reenviar por e-mail' }).click();
  await carla.getByText('O convite foi enviado há poucos minutos, aguarde um pouco.').waitFor();
  log('Carla enviou o convite por e-mail quando quis; o reenvio imediato foi bloqueado');

  // Invitation link for someone who logs in with another email address
  await bruno.goto(`${WEB}/pro/pacientes/novo`);
  await bruno.getByLabel(/E-mail do paciente/).fill(`outro.email.${run}@example.com`);
  await bruno.locator('select[name=discipline]').selectOption('nutrition');
  await bruno.getByRole('button', { name: 'Convidar por e-mail' }).click();
  const daniLink = await bruno.getByLabel('Link do convite').inputValue();
  const visitor = await (await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage();
  await visitor.goto(daniLink.replace(/^https?:\/\/[^/]+/, WEB));
  await visitor.getByRole('link', { name: 'Entrar para aceitar' }).click();
  await visitor.fill('input[name=username]', users.dani);
  await visitor.fill('input[name=password]', PASSWORD);
  await visitor.click('form[action="/api/auth/password"] button[type=submit]');
  await visitor.waitForURL(/\/convite\//);
  await visitor.getByRole('button', { name: 'Aceitar e autorizar' }).click();
  await visitor.waitForURL(/compartilhamento/);
  await visitor.getByText(/Profissional de Educação Física|Nutricionista/).first().waitFor();
  log('Dani entrou pelo link do convite com outro e-mail, voltou ao convite e aceitou');

  // Invitation by WhatsApp in one step, without an email
  let whatsappUrl = '';
  await bruno.route(/^https:\/\/wa\.me\//, route => {
    whatsappUrl = route.request().url();
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' });
  });
  await bruno.goto(`${WEB}/pro/pacientes/novo`);
  await bruno.getByLabel(/WhatsApp do paciente/).fill('(14) 99999-0000');
  await bruno.locator('select[name=discipline]').selectOption('training');
  await bruno.getByRole('button', { name: 'Mandar pelo WhatsApp' }).click();
  await bruno.waitForURL(/wa\.me/);
  const waText = new URL(whatsappUrl).searchParams.get('text') ?? '';
  assert(whatsappUrl.startsWith('https://wa.me/5514999990000?'), 'WhatsApp com o número do paciente');
  const waLink = waText.match(/https?:\/\/\S+\/convite\/\S+token=\S+/)?.[0] ?? '';
  assert(waLink, 'mensagem do WhatsApp com o link do convite');
  await bruno.unroute(/^https:\/\/wa\.me\//);
  const waVisitor = await (await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage();
  await waVisitor.goto(waLink.replace(/^https?:\/\/[^/]+/, WEB));
  await waVisitor.getByRole('link', { name: 'Entrar para aceitar' }).waitFor();
  await waVisitor.context().close();
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByText(/Convite por link/).first().waitFor();
  log('Bruno mandou um convite pelo WhatsApp sem e-mail; o link da mensagem abre o convite');

  // The patient accepts
  const ana = await session('ana');
  await ana.goto(`${WEB}/app/convites`);
  assert((await ana.getByRole('button', { name: 'Aceitar e autorizar' }).count()) === 3, 'três convites');
  await shot(ana, '02-convites');
  for (let i = 0; i < 3; i++) {
    await ana.goto(`${WEB}/app/convites`);
    await ana.getByRole('button', { name: 'Aceitar e autorizar' }).first().click();
    await ana.waitForURL(/compartilhamento/);
  }
  await ana.goto(`${WEB}/app/convites`);
  assert((await ana.getByRole('button', { name: 'Encerrar' }).count()) === 3, 'três profissionais ativos');
  log('Ana aceitou os três convites com consentimento');

  // The mobile app logs in with the site's account (Google accounts have no password)
  {
    const anonymous = await browser.newPage();
    await anonymous.goto(`${WEB}/user/app-auth/?state=e2e_state-1`);
    assert(
      new URL(anonymous.url()).pathname === '/entrar' &&
        new URL(anonymous.url()).searchParams.get('next') === '/user/app-auth?state=e2e_state-1',
      `sem login vai para a entrada e volta depois: ${anonymous.url()}`,
    );
    await anonymous.close();

    await ana.goto(`${WEB}/user/app-auth/?state=e2e_state-1`);
    await ana.getByRole('button', { name: /^Conectar o app/ }).click();
    const open = ana.getByRole('link', { name: /^Abrir o app/ });
    await open.waitFor();
    const address = new URL(await open.getAttribute('href'));
    const fragment = new URLSearchParams(address.hash.slice(1));
    assert(address.host === 'app-auth' && fragment.get('state') === 'e2e_state-1', `endereço do app: ${address.protocol}//${address.host}`);
    const api = process.env.KINUTRI_API_URL || 'http://127.0.0.1:8100';
    const refreshed = await fetch(`${api}/allauth/app/v1/tokens/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: fragment.get('token') }),
    });
    assert(refreshed.status === 200, `o login entregue ao app funciona no servidor: ${refreshed.status}`);
    log('O app entra com a conta do site: sem login a página leva à entrada; logada, entrega ao app um login que funciona');
  }

  // Diet: draft, meal, foods, substitution, goals, publish
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Nutrição · desde/ }).first().click();
  await bruno.getByPlaceholder('Ex.: Hipertrofia').fill('Hipertrofia');
  await bruno.getByRole('button', { name: 'Criar rascunho' }).click();
  await bruno.waitForURL(/\/dieta\//);
  await bruno.getByLabel('Nome', { exact: true }).fill('Almoço');
  await bruno.locator('input[name=time]').fill('12:00');
  await bruno.getByRole('button', { name: 'Adicionar refeição' }).click();
  await bruno.getByRole('heading', { name: /Almoço/ }).waitFor();
  const lunch = bruno.locator('section', { has: bruno.getByRole('heading', { name: /Almoço/ }) });
  await pick(bruno, 'Adicionar alimento', 'Arroz, tipo 1, cozido', lunch);
  const measure = lunch.locator('select[name=weight_unit]');
  await measure.locator('option', { hasText: 'colher de arroz (de servir)' }).waitFor({ state: 'attached' });
  await measure.selectOption({ label: 'colher de arroz (de servir) (45 g)' });
  await lunch.getByLabel('Quantidade').fill('3');
  await lunch.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await bruno.getByText('3 × colher de arroz (de servir)').waitFor();
  await bruno.getByText('135 g').first().waitFor();
  const lunch2 = bruno.locator('section', { has: bruno.getByRole('heading', { name: /Almoço/ }) });
  await lunch2.getByText('+ substituição').click();
  await pick(bruno, 'Alimento', 'batata', lunch2);
  await lunch2.locator('details').getByLabel('Gramas').fill('120');
  await lunch2.locator('details').getByRole('button', { name: 'Adicionar' }).click();
  await bruno.getByText(/ou 120 g de/).waitFor();
  await bruno.getByLabel('Calorias (kcal)').fill('2400');
  await bruno.getByLabel('Proteínas (g)').fill('160');
  await bruno.getByLabel('Água (ml)').fill('2500');
  await bruno.getByRole('button', { name: 'Salvar metas' }).click();
  await bruno.waitForLoadState('networkidle');
  await shot(bruno, '03-construtor-dieta');
  await bruno.getByRole('button', { name: 'Publicar para o paciente' }).click();
  await bruno.getByRole('button', { name: 'Criar nova versão para editar' }).waitFor();
  const dietUrl = bruno.url();
  log('Bruno montou e publicou a dieta (refeição, arroz em colheres de servir, substituição, metas)');

  // Training: draft, day, exercise, publish
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Treino · desde/ }).first().click();
  await bruno.getByPlaceholder('Ex.: Força A/B').fill('Força');
  await bruno.getByRole('button', { name: 'Criar rascunho' }).click();
  await bruno.waitForURL(/\/treino\//);
  await bruno.getByLabel('Nome do dia').fill('Pernas');
  await bruno.getByRole('button', { name: 'Adicionar dia' }).click();
  await bruno.getByText('Dia 1 · Pernas').waitFor();
  await bruno.getByText('+ Adicionar exercício').click();
  await pick(bruno, 'Exercício', 'agachamento completo');
  await bruno.getByLabel('Carga (kg)').fill('60');
  await bruno.getByLabel('RPE').fill('8');
  await bruno.getByLabel('Cadência').fill('3-1-1-0');
  await bruno.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await bruno.getByText(/3 × 10 · 60 kg/).waitFor();
  await shot(bruno, '04-construtor-treino');
  await bruno.getByRole('button', { name: 'Publicar para o paciente' }).click();
  await bruno.getByRole('button', { name: 'Criar nova versão para editar' }).waitFor();
  log('Bruno montou e publicou o treino (dia, exercício com carga, RPE e cadência)');

  // Team video of the exercise, recorded from the library
  await bruno.locator('a[href^="/pro/exercicios/"]').first().click();
  await bruno.waitForURL(/\/pro\/exercicios\/\d+$/);
  const exerciseUrl = bruno.url();
  assert(await bruno.getByRole('button', { name: '🎥 Gravar vídeo', exact: true }).isVisible(), 'botão de gravar');
  assert((await bruno.getByLabel('Gravar vídeo com a câmera').getAttribute('capture')) === 'environment', 'abre a câmera traseira');
  const teamMp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(4096, 3)]);
  await bruno.getByLabel('Escolher vídeo da galeria').setInputFiles({ name: 'agachamento-equipe.mp4', mimeType: 'video/mp4', buffer: teamMp4 });
  await bruno.getByLabel(/Dica de execução/).fill('Joelhos na direção dos pés');
  await bruno.getByRole('button', { name: 'Salvar vídeo' }).click();
  await bruno.getByText(/Vídeo salvo/).waitFor();
  await bruno.getByText('Joelhos na direção dos pés').waitFor();
  await bruno.setViewportSize({ width: 390, height: 844 });
  await bruno.getByLabel('Escolher vídeo da galeria').setInputFiles({ name: 'novo.mp4', mimeType: 'video/mp4', buffer: teamMp4 });
  await bruno.getByRole('button', { name: 'Salvar vídeo' }).waitFor();
  await shot(bruno, '04c-gravar-video-celular');
  await bruno.getByRole('button', { name: 'Descartar' }).click();
  await bruno.setViewportSize({ width: 1280, height: 900 });
  await bruno.goto(`${WEB}/pro/exercicios`);
  await bruno.getByText('Com vídeo da equipe (1)').waitFor();
  await shot(bruno, '04b-biblioteca');
  log('Bruno gravou o vídeo do exercício na biblioteca, com uma dica de execução');

  // The free video, shown with its credit
  const freeApi = process.env.KINUTRI_API_URL || 'http://127.0.0.1:8100';
  const freeVideo = (await (await fetch(`${freeApi}/api/v2/video/?license_author=E2E%20Autor`)).json()).results.at(-1);
  await bruno.goto(`${WEB}/pro/exercicios/${freeVideo.exercise}`);
  await bruno.getByText('Foto e vídeo gratuitos').waitFor();
  await bruno.getByText(/Crédito: E2E Autor/).waitFor();
  const freeSrc = await bruno.locator('details[open] video').first().getAttribute('src');
  assert(freeSrc?.startsWith('/media/'), `vídeo gratuito servido pelo site: ${freeSrc}`);
  log('A biblioteca mostra o vídeo gratuito do wger com o crédito do autor');

  // Search results show a small picture of each exercise
  const freeName = (await bruno.locator('h1').first().textContent())?.trim() ?? '';
  // Typing shows the matching exercises under the field, with the video playing
  await bruno.goto(`${WEB}/pro/exercicios`);
  await bruno.getByLabel('Buscar exercício').pressSequentially(freeName, { delay: 20 });
  const suggestion = bruno.getByRole('list', { name: 'Sugestões de exercícios' }).getByRole('link', { name: freeName, exact: true });
  await suggestion.waitFor();
  await suggestion.locator('video').waitFor();
  await shot(bruno, '04a-sugestoes-ao-digitar');
  await bruno.goto(`${WEB}/pro/exercicios?q=${encodeURIComponent(freeName)}`);
  const freeRow = bruno.getByRole('link', { name: freeName, exact: false }).first();
  await freeRow.waitFor();
  await freeRow.locator('video').first().waitFor();
  assert(await freeRow.locator('video').first().evaluate(v => v.loop && v.muted), 'miniatura em movimento (vídeo em loop, sem som)');

  // An exercise the library doesn't have: the team adds it and records its video
  await bruno.getByLabel('Nome do exercício').fill(freeName.toUpperCase());
  await bruno.getByRole('button', { name: 'Cadastrar e gravar o vídeo' }).click();
  await bruno.getByText(/Esse exercício já existe na biblioteca/).waitFor();
  const newExercise = `Ponte unilateral com elástico E2E ${run}`;
  await bruno.getByLabel('Nome do exercício').fill(newExercise);
  await bruno.locator('select[name=category]').selectOption({ label: 'Pernas' });
  await bruno.getByLabel('Como fazer (opcional)').fill('Deite de costas com o elástico acima dos joelhos e suba o quadril.');
  await bruno.getByRole('button', { name: 'Cadastrar e gravar o vídeo' }).click();
  await bruno.waitForURL(/\/pro\/exercicios\/\d+\?novo=1/);
  await bruno.getByText('Exercício cadastrado na biblioteca').waitFor();
  assert((await bruno.locator('h1').first().textContent())?.trim() === newExercise, 'nome do exercício novo');
  await bruno.getByText('elástico acima dos joelhos').waitFor();
  await bruno.goto(`${WEB}/pro/exercicios?q=${encodeURIComponent('elástico E2E ' + run)}`);
  await bruno.getByRole('link', { name: newExercise }).waitFor();
  log('Ao digitar, os exercícios aparecem embaixo do campo com o vídeo rodando; a busca mostra a miniatura de cada exercício; a equipe cadastra um exercício que falta (nome repetido é recusado) e ele aparece na busca');

  // Tabs: strength training by region, physiotherapy, activation and stability, stretching and mobility
  await bruno.goto(`${WEB}/pro/exercicios`);
  await bruno.getByRole('link', { name: 'Alongamento e mobilidade', exact: true }).click();
  await bruno.waitForURL(/grupo=alongamento/);
  await bruno.getByText('Alongamento de posteriores da coxa').waitFor();
  await bruno.getByText('Mobilidade de tornozelo: círculos').waitFor();
  await shot(bruno, '04d-biblioteca-mobilidade');
  await bruno.getByRole('link', { name: 'Ativação e estabilidade', exact: true }).click();
  await bruno.getByText(/^Ativação e estabilidade \(\d+\)$/).waitFor();
  assert(!(await bruno.getByText('Mobilidade de tornozelo: círculos').isVisible()), 'estabilidade sem a mobilidade');
  await bruno.getByRole('link', { name: 'Fisioterapia', exact: true }).click();
  await bruno.getByRole('link', { name: /Liberação miofascial com rolo: quadríceps/ }).waitFor();
  assert(!(await bruno.getByText('Mobilidade de tornozelo: círculos').isVisible()), 'fisioterapia sem a mobilidade');
  await bruno.goto(`${WEB}/pro/exercicios?q=fisioterapia`);
  await bruno.getByRole('link', { name: /Liberação miofascial com rolo: quadríceps/ }).waitFor();
  await bruno.getByRole('link', { name: 'Musculação', exact: true }).click();
  await bruno.getByText(/^Musculação \(\d+\)$/).waitFor();
  assert(!(await bruno.getByText('Alongamento de posteriores da coxa').isVisible()), 'musculação sem os alongamentos');
  await bruno.getByRole('navigation', { name: 'Regiões' }).getByRole('link', { name: 'Pernas', exact: true }).click();
  await bruno.waitForURL(/regiao=\d+/);
  await shot(bruno, '04e-biblioteca-musculacao');
  await bruno.getByRole('link', { name: 'Powerlifting', exact: true }).click();
  await bruno.getByRole('link', { name: 'Agachamento com pausa' }).waitFor();
  await bruno.getByRole('link', { name: /Supino Spoto/ }).waitFor();
  assert(!(await bruno.getByText('Supino reto com halteres', { exact: true }).isVisible()), 'powerlifting sem halteres');
  await bruno.getByRole('navigation', { name: 'Movimentos' }).getByRole('link', { name: 'Supino', exact: true }).click();
  await bruno.waitForURL(/mov=supino/);
  assert(!(await bruno.getByRole('link', { name: 'Agachamento com pausa' }).isVisible()), 'filtro de supino sem agachamento');
  await shot(bruno, '04f-biblioteca-powerlifting');
  log('A biblioteca tem abas de musculação (por região), powerlifting (agachamento, supino e terra), fisioterapia, ativação e estabilidade, e alongamento e mobilidade; a busca "fisioterapia" abre a fisioterapia');

  // Periodization: two phases, the first with the routine
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Treino · desde/ }).first().click();
  await bruno.getByPlaceholder('Ex.: Temporada 2027').fill('Temporada de verão');
  await bruno.getByRole('button', { name: 'Criar periodização' }).click();
  await bruno.waitForURL(/\/periodizacao\//);
  await bruno.locator('select[name=focus]').selectOption('hypertrophy');
  await bruno.getByLabel('Semanas').fill('4');
  await bruno.getByLabel('Nome (opcional)').fill('Base');
  await bruno.locator('select[name=routine]').selectOption({ label: 'Força · v1 (Publicado)' });
  await bruno.getByLabel('Intensidade (opcional)').fill('RIR 2-3');
  await bruno.getByText('Séries por semana por músculo (opcional)').click();
  await bruno.getByLabel('Quadríceps', { exact: true }).fill('12');
  await bruno.getByLabel('Peitoral', { exact: true }).fill('10');
  await bruno.getByRole('button', { name: 'Adicionar fase' }).click();
  await bruno.getByText('Treino: Força · Intensidade: RIR 2-3').waitFor();
  await bruno.getByText('Séries por semana: Peitoral 10 · Quadríceps 12').waitFor();
  await bruno.locator('select[name=focus]').selectOption('deload');
  await bruno.getByLabel('Semanas').fill('1');
  await bruno.getByRole('button', { name: 'Adicionar fase' }).click();
  await bruno.getByText('2. Deload (recuperação)').waitFor();
  await shot(bruno, '04b-periodizacao');
  await bruno.getByRole('button', { name: 'Publicar para o paciente' }).click();
  await bruno.getByRole('button', { name: 'Criar nova versão para editar' }).waitFor();
  const periodizationUrl = bruno.url();
  log('Bruno montou e publicou a periodização: 4 semanas de base com o treino Força e 1 de deload');

  // Physio protocol
  await carla.goto(`${WEB}/pro`);
  await carla.getByRole('link', { name: /Ana Fisioterapia · desde/ }).first().click();
  await carla.getByPlaceholder('Ex.: Reabilitação de joelho').fill('Joelho direito');
  await carla.getByRole('button', { name: 'Criar rascunho' }).click();
  await carla.waitForURL(/\/protocolo\//);
  await carla.getByLabel('Ou nome livre').fill('Isometria de quadríceps');
  await carla.getByLabel('Séries').fill('3');
  await carla.getByLabel('Tempo (segundos)').fill('30');
  await carla.getByLabel('Link do vídeo').fill('https://videos.example.com/quadriceps.mp4');
  await carla.getByRole('button', { name: 'Adicionar exercício' }).click();
  await carla.getByText('Isometria de quadríceps').first().waitFor();
  await carla.getByRole('button', { name: 'Publicar para o paciente' }).click();
  await carla.getByRole('button', { name: 'Criar nova versão para editar' }).waitFor();
  await shot(carla, '05-protocolo');
  log('Carla montou e publicou o protocolo com vídeo');

  // Patient day
  await ana.goto(`${WEB}/app`);
  assert(await ana.getByRole('tab', { name: 'Treino + alimentação' }).isVisible(), 'visão combinada');
  assert(await ana.getByText('Treino · Força').isVisible(), 'treino do dia');
  assert(await ana.getByText('Isometria de quadríceps').isVisible(), 'exercício de fisioterapia');
  await ana.getByText('Ver vídeo da equipe').first().click();
  const teamVideoSrc = await ana.locator('details[open] video').first().getAttribute('src');
  const teamVideoStatus = await ana.evaluate(async src => (await fetch(src, { headers: { Range: 'bytes=0-15' } })).status, teamVideoSrc);
  assert(teamVideoStatus === 206, `a paciente assiste ao vídeo da equipe: ${teamVideoStatus}`);
  await ana.getByText('Joelhos na direção dos pés').waitFor();
  const otherTeam = await carla.evaluate(async src => (await fetch(src)).status, teamVideoSrc);
  assert(otherTeam === 404, `outra equipe não vê o vídeo: ${otherTeam}`);
  await ana.getByText('3 × colher de arroz (de servir) (135 g) · Arroz, tipo 1, cozido').waitFor();
  await ana.getByRole('button', { name: 'Segui', exact: true }).click();
  await ana.getByText('Segui', { exact: true }).waitFor();
  await ana.getByRole('button', { name: '+ 300 ml' }).click();
  await ana.getByText('300 / 2500 ml').waitFor();
  await ana.getByRole('button', { name: 'Marcar como feito' }).click();
  await ana.getByText('Feito hoje').waitFor();
  await ana.locator('select[name=moment]').selectOption('before');
  await ana.locator('label', { hasText: /^2$/ }).click();
  await ana.getByRole('button', { name: 'Registrar' }).click();
  await ana.getByText('Dor registrada.').waitFor();
  await ana.locator('select[name=moment]').selectOption('after');
  await ana.locator('label', { hasText: /^6$/ }).click();
  await ana.getByRole('button', { name: 'Registrar' }).click();
  await ana.getByText('6/10').waitFor();
  await shot(ana, '06-meu-dia');
  log('Ana usou o Meu Dia: seguiu a refeição, bebeu água, fez o exercício e registrou dor');

  const phone = await browser.newContext({ ...playwright.devices['iPhone 13'], locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await phone.addCookies(await ana.context().cookies());
  const mobile = await phone.newPage();
  await mobile.goto(`${WEB}/app`);
  await mobile.screenshot({ path: path.join(shots, '07-meu-dia-celular.png'), fullPage: true, caret: 'initial' });
  await mobile.goto(`${WEB}/app?ver=alimentacao`);
  assert(!(await mobile.getByText('Treino · Força').isVisible()), 'somente alimentação esconde o treino');
  log('Meu Dia no celular e filtro "Só alimentação" conferidos');

  // Agenda: the physiotherapist schedules, the patient sees and cancels
  const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  await carla.goto(`${WEB}/pro/agenda`);
  await carla.locator('select[name=kind]').selectOption('session');
  await carla.locator('input[name=date]').fill(tomorrow);
  await carla.locator('input[name=time]').fill('14:00');
  await carla.getByLabel('Duração (min)').fill('50');
  await carla.getByRole('button', { name: 'Marcar', exact: true }).click();
  await carla.getByText('Consulta marcada.').waitFor();
  await carla.goto(`${WEB}/pro/agenda?semana=${tomorrow}`);
  await carla.getByText(/14:00 · Sessão · Ana/).waitFor();
  await shot(carla, '10b-agenda-profissional');

  await ana.goto(`${WEB}/app/agenda?mes=${tomorrow.slice(0, 7)}`);
  await ana.getByText('14:00 Sessão').first().waitFor();
  assert(await ana.getByText('Treino: Pernas').first().isVisible(), 'treino no calendário');
  assert(await ana.getByText('Periodização: Temporada de verão · Hipertrofia').isVisible(), 'periodização na agenda');
  assert(await ana.getByText('Base · sem. 1/4').first().isVisible(), 'fase e semana no calendário');
  assert(await ana.getByText('Fisio: Joelho direito').first().isVisible(), 'fisioterapia no calendário');
  await shot(ana, '10c-agenda-paciente');
  await ana.getByRole('button', { name: 'Cancelar' }).first().click();
  await ana.getByText('Nenhuma consulta marcada').waitFor();
  await carla.goto(`${WEB}/pro/agenda?semana=${tomorrow}`);
  await carla.getByText('Cancelada').waitFor();
  log('Carla marcou uma sessão; Ana viu no calendário com treino e fisioterapia, cancelou, e Carla viu cancelada');

  // Chat with a video and a photo of the exercise
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAE0lEQVR4nGM8858BK2DCLjxYJQBq5QHbT0Y1YwAAAABJRU5ErkJggg==', 'base64');
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(2048, 7)]);
  await ana.goto(`${WEB}/app/mensagens`);
  await ana.getByRole('link', { name: /Fisioterapeuta/ }).click();
  await ana.getByText('Nenhuma mensagem ainda. Escreva a primeira.').waitFor();
  await ana.locator('input[type=file]').setInputFiles({ name: 'agachamento.mp4', mimeType: 'video/mp4', buffer: MP4 });
  await ana.getByLabel('Mensagem').fill('Fiz o agachamento, segue o vídeo. Doeu um pouco no fim.');
  await ana.getByRole('button', { name: 'Enviar' }).click();
  await ana.getByText('Fiz o agachamento, segue o vídeo.', { exact: false }).waitFor();
  await ana.getByRole('button', { name: 'Enviando…' }).waitFor({ state: 'detached' });
  await ana.locator('input[type=file]').setInputFiles({ name: 'joelho.png', mimeType: 'image/png', buffer: PNG });
  await ana.getByRole('button', { name: 'Enviar' }).click();
  await ana.locator('ol[aria-label=Mensagens] img').waitFor();
  assert(await ana.locator('ol[aria-label=Mensagens] img').evaluate(img => img.complete && img.naturalWidth === 8), 'a foto enviada carrega');
  assert(await ana.locator('ol[aria-label=Mensagens] video').count() === 1, 'o vídeo aparece na conversa');
  log('Ana mandou um vídeo do exercício com texto e uma foto para a fisioterapeuta');

  await carla.goto(`${WEB}/pro`);
  await carla.getByRole('link', { name: /Mensagens\s*2/ }).waitFor();
  await carla.getByText('Último registro de fisioterapia: hoje').waitFor();
  await carla.goto(`${WEB}/pro/mensagens`);
  await carla.getByText('2 novas').waitFor();
  await carla.getByRole('link', { name: /^Ana\b/ }).click();
  await carla.getByText('Doeu um pouco no fim.', { exact: false }).waitFor();
  const videoSrc = await carla.locator('ol[aria-label=Mensagens] video').getAttribute('src');
  const partial = await carla.evaluate(async src => {
    const response = await fetch(src, { headers: { Range: 'bytes=0-11' } });
    return [response.status, response.headers.get('content-range'), (await response.arrayBuffer()).byteLength];
  }, videoSrc);
  assert(partial[0] === 206 && partial[1] === `bytes 0-11/${MP4.length}` && partial[2] === 12, `vídeo por partes: ${partial}`);
  await carla.getByLabel('Mensagem').fill('Ótimo! Na próxima, desça mais devagar e pare antes da dor.');
  await carla.getByLabel('Mensagem').press('Enter');
  await carla.locator('ol[aria-label=Mensagens]').getByText('Na próxima, desça mais devagar', { exact: false }).waitFor();
  // Opening the conversation marked Ana's messages as read: the menu badge goes away
  await carla.getByRole('link', { name: 'Mensagens', exact: true }).waitFor();
  await carla.getByText('Rendering').waitFor({ state: 'detached' }).catch(() => {});
  await shot(carla, '11b-conversa-profissional');
  const blocked = await bruno.evaluate(async src => (await fetch(src)).status, videoSrc);
  assert(blocked === 404, `outro profissional não abre o anexo (${blocked})`);
  log('Carla viu o aviso de 2 mensagens, assistiu ao vídeo (por partes) e respondeu; Bruno não abre o anexo');

  // The open conversation refreshes by itself
  await ana.locator('ol[aria-label=Mensagens]').getByText('Na próxima, desça mais devagar', { exact: false }).waitFor({ timeout: 25000 });
  await ana.getByRole('link', { name: 'Mensagens', exact: true }).waitFor();
  await ana.getByText('✓✓ lida').first().waitFor();
  await shot(ana, '11-conversa-paciente');
  log('A resposta apareceu sozinha na conversa da Ana, com as mensagens dela marcadas como lidas');

  // Execution video to the trainer, with the exercise of the routine; he reviews it from the queue
  await ana.goto(`${WEB}/app/mensagens`);
  await ana.getByRole('link', { name: /Educação Física/ }).click();
  await ana.locator('input[type=file]').setInputFiles({ name: 'serie.mp4', mimeType: 'video/mp4', buffer: MP4 });
  const exerciseSelect = ana.getByLabel('Exercício do vídeo (opcional)');
  const squatName = (await exerciseSelect.locator('option').nth(1).textContent()).trim();
  assert(squatName === 'Agachamento completo com barra', `nome do exercício em português: ${squatName}`);
  await exerciseSelect.selectOption({ index: 1 });
  await ana.getByRole('button', { name: 'Enviar' }).click();
  await ana.getByText(`Execução: ${squatName}`).waitFor();
  await ana.getByText('aguardando revisão').waitFor();
  await bruno.goto(`${WEB}/pro`);
  const anaTraining = bruno.locator('li', { hasText: 'Ana' }).filter({ hasText: 'Treino ·' });
  await anaTraining.getByText('Nenhum registro ainda').waitFor();
  await anaTraining.getByText('Sem registro recente').waitFor();
  await bruno.getByRole('link', { name: /Vídeos\s*1/ }).click();
  await bruno.getByRole('heading', { name: 'A revisar (1)' }).waitFor();
  await bruno.getByText(`${squatName} · enviado em`, { exact: false }).waitFor();
  await shot(bruno, '11c-videos-para-revisar');
  await bruno.getByLabel('Comentário para o paciente (opcional)').fill('Boa descida. Mantenha os joelhos alinhados com os pés.');
  await bruno.getByRole('button', { name: 'Marcar como revisado' }).click();
  await bruno.getByText('Nenhum vídeo para revisar').waitFor();
  await bruno.getByText('revisado em', { exact: false }).waitFor();
  await ana.reload();
  await ana.getByText('vídeo revisado').waitFor();
  await ana.getByText('Mantenha os joelhos alinhados com os pés.', { exact: false }).waitFor();
  log(`Ana mandou o vídeo do ${squatName} para o personal, que revisou na fila e comentou na conversa`);

  // Sharing
  await ana.goto(`${WEB}/app/compartilhamento`);
  const brunoTraining = ana.locator('section', { hasText: 'Profissional de Educação Física' });
  await brunoTraining.getByRole('button', { name: 'Compartilhar Registros de dor' }).click();
  await ana.getByRole('button', { name: 'Parar de compartilhar Registros de dor' }).waitFor();
  await shot(ana, '08-compartilhamento');
  log('Ana compartilhou os registros de dor com o personal');

  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Treino · desde/ }).first().click();
  await bruno.getByText(/registro\(s\) nos últimos 28 dias/).waitFor();
  log('O personal vê o resumo de dor compartilhado');

  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Nutrição · desde/ }).first().click();
  await bruno.getByText('Nada compartilhado').waitFor();
  assert(await bruno.getByText(/kcal/).first().isVisible(), 'diário com a refeição seguida');
  await shot(bruno, '09-ficha-nutricao');
  log('O nutricionista vê o diário, mas nada que não foi compartilhado com ele');

  // Pain alert
  await carla.goto(`${WEB}/pro/alertas`);
  await carla.getByText('Aumentou após os exercícios').first().waitFor();
  await shot(carla, '10-alertas');
  log('Carla recebeu o alerta de aumento de dor');

  // New version keeps the old one
  await bruno.goto(dietUrl);
  await bruno.getByRole('button', { name: 'Criar nova versão para editar' }).click();
  await bruno.getByText('versão 2').waitFor();
  await bruno.getByLabel('Calorias (kcal)').fill('2200');
  await bruno.getByRole('button', { name: 'Salvar metas' }).click();
  await bruno.waitForLoadState('networkidle');
  await bruno.getByRole('button', { name: 'Publicar para o paciente' }).click();
  await bruno.getByRole('link', { name: 'v1 · Versão anterior' }).waitFor();
  log('Nova versão da dieta publicada; a versão 1 ficou no histórico');

  await ana.goto(`${WEB}/app`);
  await ana.getByText(/\/ 2200 kcal/).waitFor();
  log('Ana passou a ver a meta da nova versão');

  // Nutritional assessment: anamnesis, anthropometry and energy needs
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Nutrição · desde/ }).first().click();
  await bruno.getByRole('link', { name: 'Avaliar' }).click();
  await bruno.waitForURL(/\/avaliacao$/);
  await bruno.getByLabel('Queixa principal e objetivo').fill('Perder gordura mantendo a massa muscular');
  await bruno.getByLabel('Alergias e intolerâncias').fill('Intolerância à lactose');
  await bruno.getByRole('button', { name: 'Salvar anamnese' }).click();
  await bruno.getByRole('definition').filter({ hasText: 'Intolerância à lactose' }).waitFor();
  await bruno.getByLabel('Idade (anos)').fill('30');
  await bruno.getByLabel('Altura (cm)').fill('165');
  await bruno.getByLabel('Peso (kg)').fill('65');
  await bruno.getByLabel('Cintura (cm)').fill('70');
  await bruno.getByLabel('Quadril (cm)').fill('98');
  await bruno.getByLabel('Ajuste (kcal)').fill('-400');
  await bruno.getByText('Dobras cutâneas (mm)').click();
  await bruno.getByRole('combobox', { name: /^Protocolo/ }).selectOption('jp3');
  await bruno.getByLabel('Tríceps', { exact: true }).fill('18');
  await bruno.getByLabel('Suprailíaca', { exact: true }).fill('15');
  await bruno.getByLabel('Coxa', { exact: true }).fill('25');
  await bruno.getByLabel('Proteína (g/kg)').fill('1,6');
  await bruno.getByLabel('Gordura (% das kcal)').fill('30');
  await bruno.getByRole('button', { name: 'Calcular e registrar' }).click();
  await bruno.getByRole('button', { name: /Criar plano com 1\.484 kcal/ }).waitFor();
  assert(await bruno.getByText('1.370 kcal').isVisible(), 'taxa metabólica basal (Mifflin)');
  assert(await bruno.getByText('1.884 kcal').isVisible(), 'gasto energético total');
  assert(await bruno.getByText('Eutrofia').isVisible(), 'classificação do IMC');
  assert(await bruno.getByText('23,5%').isVisible(), '% de gordura pelas dobras (Jackson-Pollock 3)');
  assert(await bruno.getByText('104 g').isVisible(), 'proteínas: 1,6 g/kg');
  assert(await bruno.getByText('157 g').isVisible(), 'carboidratos: o restante');
  await shot(bruno, '12-avaliacao-nutricional');
  log('Bruno registrou a anamnese e a avaliação com dobras; meta de 1.484 kcal dividida em macros');

  await ana.goto(`${WEB}/app/evolucao`);
  await ana.getByText('1.484 kcal').waitFor();
  await shot(ana, '12b-evolucao-paciente');
  log('Ana vê a avaliação e a meta na Evolução');

  await ana.goto(`${WEB}/app/compartilhamento`);
  await ana
    .locator('section', { hasText: 'Profissional de Educação Física' })
    .getByRole('button', { name: 'Compartilhar Peso e medidas' })
    .click();
  await ana.getByRole('button', { name: 'Parar de compartilhar Peso e medidas' }).waitFor();
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Treino · desde/ }).first().click();
  await bruno.getByText(/Avaliação nutricional de .*: 65 kg · IMC 23,9 · cintura 70 cm · 23,5% de gordura/).waitFor();
  assert(!(await bruno.getByText('1.484 kcal').isVisible()), 'o personal não vê a meta de calorias');
  log('Ana compartilhou peso e medidas com o personal: ele vê a antropometria, não as metas');

  // Planned versus done: three sets logged today (as the mobile app does)
  manageShell(
    [
        'from django.contrib.auth.models import User',
        'from django.utils import timezone',
        'from wger.manager.models import Routine, SlotEntry, WorkoutLog',
        `user = User.objects.get(username='${users.ana}')`,
        "routine = Routine.objects.get(user=user, status='published')",
        'entry = SlotEntry.objects.filter(slot__day__routine=routine).first()',
        'for _ in range(3):',
        '    WorkoutLog.objects.create(user=user, routine=routine, exercise=entry.exercise, date=timezone.now(), repetitions=10, weight=60, rir=2)',
      ].join('\n'),
  );
  await bruno.goto(periodizationUrl);
  await bruno.getByText('Planejado x realizado').waitFor();
  // One training day repeated daily: 7 sessions of 3 sets a week, 4 weeks
  await bruno.getByText('3 de 84 séries (4%) · RIR médio 2').waitFor();
  await bruno.getByRole('radio', { name: 'Tonelagem' }).click();
  await bruno.getByText('1.800 de 50.400 kg (4%) · RIR médio 2').waitFor();
  await bruno.getByRole('radio', { name: 'Séries' }).click();
  await bruno.getByRole('img', { name: /Base · semana 1/ }).hover();
  await bruno.getByText('Realizado: 3 séries (14%)').waitFor();
  // The squat trains the quadriceps (21 sets a week in the routine); no exercise for the chest
  const quads = bruno.getByRole('row').filter({ hasText: 'Quadríceps' });
  assert((await quads.innerText()).replace(/\s+/g, ' ').startsWith('Quadríceps 12 21 3 –'), `séries de quadríceps: ${await quads.innerText()}`);
  const chest = bruno.getByRole('row').filter({ hasText: 'Peitoral' });
  assert((await chest.innerText()).includes('abaixo da meta'), 'peitoral abaixo da meta no treino');
  await shot(bruno, '13-planejado-realizado');
  log('O personal comparou o planejado com o realizado na fase (séries, tonelagem e séries por músculo)');

  await ana.goto(`${WEB}/app/evolucao`);
  await ana.getByText('Treino planejado x realizado · Temporada de verão').waitFor();
  await ana.getByText('3 de 84 séries (4%) · RIR médio 2').waitFor();
  log('Ana vê o próprio planejado x realizado na Evolução');

  // Consistency: today she trained, ate, drank water and did the physio exercise
  await ana.goto(`${WEB}/app/constancia`);
  const todayBr = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  await ana.getByText('1 dia', { exact: true }).waitFor();
  await ana.getByRole('img', { name: `Treino, ${todayBr}: treino feito` }).waitFor();
  await ana.getByRole('img', { name: `Refeições registradas, ${todayBr}: refeições registradas` }).waitFor();
  await ana.getByRole('img', { name: `Fisioterapia, ${todayBr}: exercícios feitos` }).waitFor();
  await ana.getByRole('heading', { name: 'Conquistas' }).waitFor();
  await ana.getByText('Conclua 10 treinos').waitFor();
  await shot(ana, '14-constancia');
  log('Ana vê a constância e as conquistas em português do Brasil');

  // The trainer turns achievements and the streak off for Ana, then on again
  await bruno.goto(`${WEB}/pro`);
  await bruno.getByRole('link', { name: /Ana Treino · desde/ }).first().click();
  await bruno.getByRole('button', { name: 'Desativar para este paciente' }).click();
  await bruno.getByText('Desativadas por você').waitFor();
  await ana.reload();
  await ana.getByText(/Conquistas e sequência desativadas por .*, que acompanha você/).waitFor();
  assert(!(await ana.getByText('Sequência', { exact: true }).isVisible()), 'sequência escondida');
  await bruno.getByRole('button', { name: 'Ativar de novo' }).click();
  await bruno.getByRole('button', { name: 'Desativar para este paciente' }).waitFor();
  await ana.reload();
  await ana.getByText('Sequência', { exact: true }).waitFor();
  log('O personal desativou as conquistas e a sequência da Ana e ativou de novo');

  // From the library: pick an exercise, set the prescription and add it to a student's weekday
  await bruno.goto(exerciseUrl);
  await bruno.getByText('Adicionar ao treino de um aluno').waitFor();
  const anaOption = await bruno.locator('select[name=relationship] option', { hasText: 'Ana' }).first().getAttribute('value');
  await bruno.locator('select[name=relationship]').selectOption(anaOption);
  await bruno.locator('select[name=weekday]').selectOption('3');
  await bruno.getByLabel('Séries').fill('4');
  await bruno.getByLabel('Repetições').fill('8');
  await bruno.getByLabel('% de 1RM').fill('75');
  await bruno.getByLabel('Descanso (s)').fill('120');
  await bruno.getByRole('button', { name: 'Adicionar ao treino' }).click();
  await bruno.getByText(/Adicionado ao treino de .* na quarta-feira/).waitFor();
  await shot(bruno, '04g-adicionar-ao-aluno');
  await bruno.getByRole('link', { name: 'Ver o treino' }).click();
  await bruno.getByText(/Quarta-feira/).first().waitFor();
  await bruno.getByText(/4 × 8/).first().waitFor();
  await bruno.getByText(/75% de 1RM/).first().waitFor();
  await bruno.getByRole('button', { name: 'Criar nova versão para editar' }).waitFor();
  log('Da biblioteca, o personal adicionou o exercício ao treino da Ana na quarta-feira (4 × 8, 75% de 1RM) e liberou');

  // Without any routine, the library creates a weekly one: Monday to Sunday, rest on the days without exercises
  manageShell(
    [
      'from django.contrib.auth.models import User',
      'from wger.manager.models import Routine',
      `Routine.objects.filter(user=User.objects.get(username='${users.ana}')).update(status='archived')`,
    ].join('\n'),
  );
  await bruno.goto(exerciseUrl);
  await bruno.locator('select[name=relationship]').selectOption(anaOption);
  await bruno.locator('select[name=weekday]').selectOption('5');
  await bruno.getByLabel('Séries').fill('3');
  await bruno.getByLabel('Repetições').fill('12');
  await bruno.getByRole('button', { name: 'Adicionar ao treino' }).click();
  await bruno.getByText(/Adicionado ao treino de .* na sexta-feira/).waitFor();
  await bruno.getByRole('link', { name: 'Ver o treino' }).click();
  await bruno.getByText('Dia 5 · Sexta-feira').waitFor();
  await bruno.getByText(/3 × 12/).first().waitFor();
  assert((await bruno.getByText(/^Dia \d · Descanso$/).count()) === 6, 'os outros seis dias ficam de descanso');
  log('Sem treino, a biblioteca criou a semana da Ana (segunda a domingo) com o exercício na sexta-feira');

  // Email notices: on by default, each one can be turned off
  await ana.goto(`${WEB}/conta/avisos`);
  const messagesNotice = ana.getByLabel('Mensagens novas por e-mail');
  assert(await messagesNotice.isChecked(), 'aviso de mensagens ligado por padrão');
  await messagesNotice.uncheck();
  await ana.getByRole('button', { name: 'Salvar' }).click();
  await ana.getByText('Preferências salvas.').waitFor();
  await ana.reload();
  assert(!(await ana.getByLabel('Mensagens novas por e-mail').isChecked()), 'aviso de mensagens desligado');
  assert(await ana.getByLabel('Mensagens novas por celular').isChecked(), 'aviso no celular continua ligado');
  assert(await ana.getByLabel('Atendimentos por e-mail').isChecked(), 'aviso de atendimentos continua ligado');
  await ana.getByText('Nenhum celular recebe avisos ainda.', { exact: false }).waitFor();
  log('Ana desligou o e-mail de mensagens novas e manteve os outros avisos (e-mail e celular)');

  // LGPD: export and deletion request
  await ana.goto(`${WEB}/app/privacidade`);
  const [download] = await Promise.all([ana.waitForEvent('download'), ana.getByRole('link', { name: 'Baixar arquivo (JSON)' }).click()]);
  const exported = JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(), 'utf8'));
  assert(download.suggestedFilename().startsWith(`dados-${users.ana}`), 'nome do arquivo exportado');
  assert(exported.nutrition.NutritionPlan.length === 2, 'as duas versões da dieta na exportação');
  assert(exported.physio.PainRecord.length === 2, 'registros de dor na exportação');
  assert(exported.care.reads_of_your_shared_data.length > 0, 'acessos aos dados compartilhados na exportação');
  assert(exported.care.messages.length === 5, 'as mensagens na exportação');
  assert(exported.care.messages.some(m => m.exercise && m.reviewed_at), 'o vídeo de execução revisado na exportação');
  assert(exported.nutrition.NutritionalAssessment.length === 1, 'a avaliação nutricional na exportação');
  log('Ana baixou os seus dados (dietas, dor, mensagens e quem acessou o que ela compartilhou)');

  await visitor.goto(`${WEB}/app/privacidade`);
  await visitor.getByLabel('Digite EXCLUIR para confirmar').fill('excluir');
  await visitor.getByRole('button', { name: 'Pedir a exclusão da conta' }).click();
  await visitor.getByText('Pedido de exclusão registrado.').waitFor();
  await visitor.getByRole('button', { name: 'Desistir da exclusão' }).waitFor();
  await bruno.goto(`${WEB}/pro`);
  assert(!(await bruno.getByRole('link', { name: /Dani Nutrição · desde/ }).isVisible()), 'Dani saiu da lista do nutricionista');
  log('Dani pediu a exclusão: o acompanhamento terminou na hora e o pedido ficou em análise');

  // Professional subscription: after the free trial, only a paid month opens the professional area
  {
    await carla.goto(`${WEB}/conta/assinatura`);
    await carla.getByText('Teste grátis: faltam 14 dias', { exact: false }).waitFor();
    manageShell(
      [
        'from datetime import timedelta',
        'from django.utils import timezone',
        'from wger.care.models import ProfessionalAccess',
        `ProfessionalAccess.objects.filter(user__username='${users.carla}').update(trial_ends=timezone.now() - timedelta(minutes=1))`,
      ].join('\n'),
    );
    await carla.goto(`${WEB}/pro`);
    await carla.waitForURL(/\/conta\/assinatura/);
    await carla.getByText('Seu período terminou', { exact: false }).waitFor();
    await ana.goto(`${WEB}/app`);
    assert(!ana.url().includes('/conta/assinatura'), 'a paciente não paga nada');
    await carla.route(/^https:\/\/(www|sandbox)\.mercadopago\.com\.br\//, route =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Mercado Pago (teste)</h1>' }),
    );
    await carla.getByRole('button', { name: 'Assinar com Pix ou cartão' }).click();
    await carla.getByText('Mercado Pago (teste)').waitFor();
    const reference = Object.keys(preferences).at(-1);
    assert(preferences[reference].items[0].unit_price === 20, `mensalidade de R$ 20: ${JSON.stringify(preferences[reference].items)}`);
    const mpId = String(parseInt(run, 36) + 1);
    const api = process.env.KINUTRI_API_URL || 'http://127.0.0.1:8100';
    const notice = await fetch(`${api}/api/v2/payment-notice/?data.id=${mpId}&type=payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signature': mpSignature(mpId, 'e2e-2'), 'x-request-id': 'e2e-2' },
      body: JSON.stringify({ type: 'payment', data: { id: mpId } }),
    });
    assert(notice.status === 200, `aviso assinado aceito: ${notice.status}`);
    await carla.goto(`${WEB}/conta/assinatura?id=${reference}&payment_id=${mpId}&status=approved`);
    await carla.getByText('Pagamento aprovado. Obrigado!').waitFor();
    await carla.getByText('Assinatura ativa até', { exact: false }).waitFor();
    await shot(carla, '00-assinatura');
    await carla.goto(`${WEB}/pro`);
    await carla.getByRole('link', { name: 'Pacientes' }).first().waitFor();
    assert(!carla.url().includes('/conta/assinatura'), 'a área profissional abriu depois do pagamento');
    log('Assinatura: com o teste grátis vencido, a Carla foi levada à assinatura; pagou R$ 20 no Mercado Pago e a área profissional voltou; a paciente não foi afetada');
  }

  const anonymous = await (await browser.newContext()).newPage();
  watch(anonymous, 'visitante');
  const protectedPage = await anonymous.goto(`${WEB}/pro`);
  assert(protectedPage.ok(), `área protegida sem login: ${protectedPage.status()}`);
  await anonymous.waitForURL(/\/entrar$/);
  await anonymous.getByText('ALMOVA').first().waitFor();
  // A new login of a professional asks for the code; a wrong one is refused
  const login = await (await browser.newContext()).newPage();
  watch(login, 'bruno (novo login)');
  await login.goto(`${WEB}/entrar`);
  if (!(await login.locator('input[name=username]').isVisible())) {
    await login.getByText('Acesso de desenvolvimento').click();
  }
  await login.fill('input[name=username]', users.bruno);
  await login.fill('input[name=password]', PASSWORD);
  await login.click('form[action="/api/auth/password"] button[type=submit]');
  await login.waitForURL(/\/entrar\/codigo/);
  const wrong = totp(totpSecrets.bruno) === '000000' ? '111111' : '000000';
  await login.getByLabel('Código').fill(wrong);
  await login.getByRole('button', { name: 'Confirmar' }).click();
  await login.waitForURL(/\/entrar\/codigo\?.*erro=/);
  assert(!(await login.context().cookies()).some(c => c.name === 'kn_access'), 'sem sessão com código errado');
  await login.getByLabel('Código').fill(await freshCode('bruno'));
  await login.getByRole('button', { name: 'Confirmar' }).click();
  await login.waitForURL(/\/(inicio|pro|app)/);
  log('Novo login do Bruno pediu o código do autenticador e recusou um código errado');

  log('Sem login, a área profissional leva à tela de entrada do ALMOVA');

  const policy = protectedPage.headers()['content-security-policy'] ?? '';
  assert(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(policy), `política de segurança (CSP): ${policy}`);
  assert(policy.includes("frame-ancestors 'none'") && policy.includes("object-src 'none'"), 'CSP sem frames nem plugins');
  const nonce = policy.match(/'nonce-([^']+)'/)[1];
  const again = (await anonymous.goto(`${WEB}/entrar`)).headers()['content-security-policy'];
  assert(!again.includes(nonce), 'nonce novo a cada página');
  if (process.env.KINUTRI_EXPECT_PRODUCTION === '1') {
    const hsts = protectedPage.headers()['strict-transport-security'] ?? '';
    assert(hsts.startsWith('max-age=63072000'), `HSTS: ${hsts}`);
    assert(!policy.includes('unsafe-eval'), 'sem unsafe-eval em produção');
    // In development, `next dev` inserts scripts at runtime, which 'strict-dynamic' allows without a nonce
    const scripts = await anonymous.evaluate(() => [...document.scripts].map(script => script.nonce));
    assert(scripts.length > 0 && scripts.every(Boolean), `todos os scripts com o nonce (${scripts.length})`);
  }
  log('Cada página tem a política de segurança (CSP) com nonce próprio, sem violações no navegador');

  assert(errors.length === 0, `erros no navegador: ${errors.join(' | ')}`);
  console.log('\nTudo certo. Capturas em e2e/screenshots/');
} catch (error) {
  for (const [index, context] of browser.contexts().entries()) {
    for (const [i, page] of context.pages().entries()) {
      await page.screenshot({ path: path.join(shots, `falha-${index}-${i}.png`), fullPage: true, caret: 'initial' }).catch(() => {});
      console.error(`falha-${index}-${i}: ${page.url()}`);
    }
  }
  console.error(error);
  console.error('Erros no navegador:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  mpServer.close();
}
