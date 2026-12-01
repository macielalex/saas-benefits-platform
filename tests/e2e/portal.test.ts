// Testes ponta a ponta do portal no navegador, contra a stack em execução
// (docker compose --profile app up -d). Usa o Chrome instalado; caminho em CHROME_PATH.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

const PORTAL = process.env.PORTAL_URL ?? 'http://empresa-a.localhost:5173';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const SAMPLE = readFileSync(resolve(import.meta.dirname, '../../samples/01-valido.csv'), 'utf8');

async function clickByText(page: Page, selector: string, text: string) {
  await page.waitForFunction(
    (sel: string, t: string) => [...document.querySelectorAll(sel)].some((x) => x.textContent?.trim().includes(t)),
    { timeout: 15000 },
    selector,
    text,
  );
  await page.evaluate(
    (sel: string, t: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((x) => x.textContent?.trim().includes(t))?.click(),
    selector,
    text,
  );
}

// Se a sessão ainda estiver válida (cookie de refresh), o portal entra direto; senão, faz login.
async function loginAsRh(page: Page) {
  await page.goto(PORTAL, { waitUntil: 'networkidle0' });
  await page.waitForFunction(
    () => !!document.querySelector('button[type=submit]') || [...document.querySelectorAll('a')].some((x) => x.innerText.trim() === 'Importações'),
    { timeout: 15000 },
  );
  if (await page.$('button[type=submit]')) {
    await clickByText(page, 'button', 'Preencher com o acesso de demonstração');
    await page.click('button[type=submit]');
  }
  await page.waitForFunction(() => [...document.querySelectorAll('a')].some((x) => x.innerText.trim() === 'Importações'), { timeout: 15000 });
}

function setTextarea(page: Page, value: string) {
  return page.evaluate((text: string) => {
    const el = document.querySelector('textarea[aria-label]') as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

describe('portal ponta a ponta', { concurrency: false }, () => {
  let browser: Browser;
  let page: Page;

  before(async () => {
    browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 860 });
  });

  after(async () => {
    await browser?.close();
  });

  it('login com o acesso de demonstração leva às importações', async () => {
    await loginAsRh(page);
    const heading = await page.$eval('h1', (h) => h.innerText);
    assert.equal(heading, 'Importar beneficiários');
  });

  it('envia um CSV válido e a lista mostra a importação concluída', async () => {
    await loginAsRh(page);
    await page.waitForSelector('textarea[aria-label]');
    await setTextarea(page, SAMPLE);
    await clickByText(page, 'button', 'Enviar importação');
    await page.waitForFunction(() => document.body.innerText.includes('Importação enviada'), { timeout: 15000 });
    await page.waitForFunction(() => document.body.innerText.includes('Concluída'), { timeout: 60000 });
  });

  it('monitoramento mostra números, alertas e a seção de falhas com o motivo', async () => {
    await loginAsRh(page);
    await clickByText(page, 'a', 'Monitoramento');
    // Espera os números carregarem (a seção de falhas aparece antes da chamada terminar).
    await page.waitForFunction(() => document.body.innerText.includes('Taxa de sucesso'), { timeout: 15000 });
    await page.waitForFunction(() => document.body.innerText.includes('Falhas recentes'), { timeout: 15000 });
    const text = await page.evaluate(() => document.body.innerText);
    assert.match(text, /Alertas ativos/);
    assert.match(text, /Taxa de sucesso/);
  });

  it('arquitetura mostra os quatro serviços operacionais', async () => {
    await loginAsRh(page);
    await clickByText(page, 'a', 'Arquitetura');
    await page.waitForFunction(() => [...document.querySelectorAll('p')].filter((p) => p.innerText === 'Operacional').length >= 4, { timeout: 20000 });
  });

  it('faturas carrega com totais', async () => {
    await loginAsRh(page);
    await clickByText(page, 'a', 'Faturas');
    await page.waitForFunction(() => document.body.innerText.includes('Em aberto'), { timeout: 15000 });
  });

  it('sessão expirada no envio volta ao login com aviso', async () => {
    await loginAsRh(page);
    await page.waitForSelector('textarea[aria-label]');
    await setTextarea(page, SAMPLE);
    // Força 401 no envio e remove o cookie de refresh, para a renovação falhar.
    await page.setRequestInterception(true);
    const handler = (req: import('puppeteer-core').HTTPRequest) => {
      if (req.method() === 'POST' && req.url().includes('/beneficiaries/import')) {
        // Precisa de CORS: sem ele o navegador trata a resposta como falha de rede, não como 401.
        return req.respond({
          status: 401,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': PORTAL, 'Access-Control-Allow-Credentials': 'true' },
          body: '{"error":"token inválido"}',
        });
      }
      return req.continue();
    };
    page.on('request', handler);
    await page.deleteCookie({ name: 'refresh_token', domain: 'localhost', path: '/auth' });
    await clickByText(page, 'button', 'Enviar importação');
    await page.waitForSelector('input[type=email]', { timeout: 15000 });
    const notice = await page.$eval('[role=status]', (x) => (x as HTMLElement).innerText).catch(() => '');
    page.off('request', handler);
    await page.setRequestInterception(false);
    assert.match(notice, /Sua sessão expirou/);
  });
});
