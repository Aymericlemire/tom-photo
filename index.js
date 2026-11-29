import { checkReservation } from './src/services/bookingService.js';
import { creeEmailDeConfirmation } from './src/templates/confirmation.js';
import { sendEmail } from './src/services/emailService.js';
import { verifierConnexion } from './src/services/emailService.js';
import 'dotenv/config';

const reservation = {
    nom: "LEMIRE",
    prenom: "Aymeric",
    email: process.env.TEST_EMAIL,
    date: "28/06/2026",
    heure: "14H00",
    prestation: "Portrait"
};

const resultat = checkReservation(reservation);

console.log("Résultat :", resultat);
if (resultat === "Réservation validée !") {

    if (!await verifierConnexion()) {
        console.error("Envoi annulé : la connexion Gmail a échoué.");
        process.exitCode = 1;
    } else {
        const email = creeEmailDeConfirmation(reservation);

        console.log("\n--- EMAIL DE CONFIRMATION ---");
        console.log("Destinataire :", reservation.email);
        console.log("Objet :", email.objet);
        console.log("Message :", email.message);

        try {
            const resultatEnvoi = await sendEmail(
                reservation.email,
                email.objet,
                email.message
            );

            console.log("\nE-mail envoyé avec succès !");
            console.log("Message ID :", resultatEnvoi.messageId);

        } catch (error) {
            console.error("Erreur d'envoi :", error.message);
            process.exitCode = 1;
        }
    }
} else {
    console.log("Impossible de générer l'e-mail : réservation incomplète.");
    process.exitCode = 1;
}
