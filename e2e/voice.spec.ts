import { expect, test, type Page } from '@playwright/test';
import { signInOk } from './helpers';

// A fake speech recogniser: pressing the mic "hears" whatever the test sets.
async function fakeSpeech(page: Page, heard: string) {
  await page.addInitScript((text) => {
    class Fake {
      lang = ''; interimResults = false; maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: text }]] }); this.onend?.(); }, 20); }
      stop() { this.onend?.(); }
      abort() { /* nothing */ }
    }
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: Fake, configurable: true, writable: true });
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true, writable: true });
  }, heard);
}

test.describe('Voice commands (Phase 11c)', () => {
  test('first use shows the privacy note, then a spoken command opens a screen', async ({ page }) => {
    await fakeSpeech(page, 'open the water tank');
    await signInOk(page, 'resident');
    await page.getByRole('button', { name: /^Voice/ }).click();
    const note = page.getByRole('dialog', { name: 'Voice commands privacy note' });
    await expect(note).toContainText('send the audio');
    await expect(note).toContainText('cannot pay, open gates');
    await note.getByRole('button', { name: 'Allow and start' }).click();
    await expect(page.getByRole('heading', { name: /water/i, level: 1 })).toBeVisible();
    // asked only once
    await page.getByRole('button', { name: /^Voice/ }).click();
    await expect(page.getByRole('dialog', { name: 'Voice commands privacy note' })).toHaveCount(0);
  });

  test('"Not now" starts nothing, and voice refuses actions and screens the role cannot open', async ({ page }) => {
    await fakeSpeech(page, 'open the gate');
    await signInOk(page, 'resident');
    await page.getByRole('button', { name: /^Voice/ }).click();
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Listening' })).toHaveCount(0);
    await page.getByRole('button', { name: /^Voice/ }).click();
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await expect(page.getByText('Voice only opens screens. Please do that by tapping.')).toBeVisible();
    await expect(page).toHaveURL(/\/home/);
  });

  test('a browser without speech support says so', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true, writable: true });
      Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true, writable: true });
    });
    await signInOk(page, 'resident');
    await page.evaluate(() => localStorage.setItem('nexus.voice.consent', 'yes'));
    await page.getByRole('button', { name: /^Voice/ }).click();
    await expect(page.getByText(/not supported in this browser/)).toBeVisible();
  });
});
