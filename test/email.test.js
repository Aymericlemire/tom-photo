import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function runScenario(scenario, email = 'test@example.com', gmailUser = 'sender@example.com') {
    const script = `
        import nodemailer from 'nodemailer';
        const realSetTimeout = globalThis.setTimeout;
        if (${JSON.stringify(scenario)} === 'timeout') {
            globalThis.setTimeout = (callback, delay, ...args) =>
                realSetTimeout(callback, delay === 60000 ? 1 : delay, ...args);
        }
        nodemailer.createTransport = () => ({
            async verify() {
                console.log('VERIFY_CALLED');
                if (${JSON.stringify(scenario)} === 'verify-error') throw new Error('Connection closed');
            },
            async sendMail(mail) {
                console.log('SEND_CALLED');
                if (${JSON.stringify(scenario)} === 'send-error') throw new Error('Send failed');
                if (${JSON.stringify(scenario)} === 'timeout') {
                    await new Promise((resolve, reject) => {
                        mail.signal.addEventListener('abort', () => reject(new Error('aborted')));
                    });
                }
                return { messageId: 'test-id' };
            }
        });
        await import('./index.js');
    `;
    return spawnSync(process.execPath, ['--input-type=module', '-e', script], {
        cwd: process.cwd(),
        env: { ...process.env, TEST_EMAIL: email, GMAIL_USER: gmailUser },
        encoding: 'utf8',
        timeout: 5000
    });
}

test('annule l’envoi si la connexion échoue', () => {
    const result = runScenario('verify-error');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Connection closed/);
    assert.match(result.stderr, /Envoi annulé/);
    assert.doesNotMatch(result.stdout, /SEND_CALLED/);
    assert.doesNotMatch(result.stderr, /unsettled top-level await/);
});

test('envoie après une vérification réussie et signale les erreurs', () => {
    const success = runScenario('success');
    assert.equal(success.status, 0);
    assert.match(success.stdout, /SEND_CALLED/);
    assert.match(success.stdout, /test-id/);

    const failure = runScenario('send-error');
    assert.equal(failure.status, 1);
    assert.match(failure.stderr, /Send failed/);
});

test('annule un envoi bloqué et avertit de vérifier avant de réessayer', () => {
    const result = runScenario('timeout');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Délai d'envoi dépassé/);
    assert.match(result.stderr, /vérifiez si l'e-mail a été envoyé/);
});

test('ne se connecte pas pour une réservation incomplète', () => {
    const result = runScenario('verify-error', '');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /réservation incomplète/);
    assert.doesNotMatch(result.stderr, /Connection closed/);
});

test('signale une adresse Gmail invalide avant toute connexion', () => {
    const result = runScenario('success', 'test@example.com', 'invalid-user');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /GMAIL_USER doit être l'adresse e-mail complète/);
    assert.doesNotMatch(result.stdout, /VERIFY_CALLED|SEND_CALLED/);
});
