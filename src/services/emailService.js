
import nodemailer from 'nodemailer';
import 'dotenv/config';

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        type: 'OAuth2',
        user: process.env.GMAIL_USER,
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        refreshToken: process.env.GOOGLE_REFRESH_TOKEN
    }
});

function verifierCompteGmail() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.GMAIL_USER || '')) {
        throw new Error("GMAIL_USER doit être l'adresse e-mail complète du compte Gmail autorisé.");
    }
}

export async function sendEmail(destinataire, sujet, message) {
    verifierCompteGmail();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60_000);
    try {
        return await transporter.sendMail({
            from: process.env.GMAIL_USER,
            to: destinataire,
            subject: sujet,
            text: message,
            signal: controller.signal
        });
    } catch (error) {
        if (controller.signal.aborted) {
            throw new Error("Délai d'envoi dépassé : vérifiez si l'e-mail a été envoyé avant de réessayer.", { cause: error });
        }
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}


export async function verifierConnexion() {
    try {
        verifierCompteGmail();
        await transporter.verify();
        console.log('Connexion Gmail réussie !');
        return true;
    } catch (error) {
        console.error('Erreur de connexion Gmail :', error.message);
        return false;
    }
}
