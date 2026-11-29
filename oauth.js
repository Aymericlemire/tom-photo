
import 'dotenv/config';
import { google } from 'googleapis';
import http from 'node:http';

const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
);

const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://mail.google.com/']
});

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost:3000');

    if (url.pathname !== '/oauth2callback') {
        res.end('Route inconnue');
        return;
    }

    const code = url.searchParams.get('code');

    if (!code) {
        res.end('Autorisation manquante');
        return;
    }

    try {
        const { tokens } = await oauth2Client.getToken(code);

        console.log('Refresh token récupéré :', Boolean(tokens.refresh_token));

        if (tokens.refresh_token) {
            console.log('\nAjoute cette valeur dans GOOGLE_REFRESH_TOKEN de ton .env :');
            console.log(tokens.refresh_token);
        } else {
            console.log('Aucun refresh token reçu. Il faudra renouveler le consentement.');
        }

        res.end('Connexion Google réussie ! Tu peux fermer cette page.');
    } catch (error) {
    console.error('Erreur OAuth :', error.message);
    console.error('Détails Google :', error.response?.data || error);
    res.end('Erreur pendant la connexion Google.');
    } finally {
        server.close();
    }
});

server.listen(3000, () => {
    console.log('Serveur OAuth démarré sur http://localhost:3000');
    console.log("L'autorisation SMTP demandée donne un accès complet à votre boîte Gmail.");
    console.log('\nOuvre cette adresse dans ton navigateur :\n');
    console.log(authUrl);
});
