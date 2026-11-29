export function creeEmailDeConfirmation (Reservation) {
    return {
        objet: "Confirmation De réservation - Tom Photo",

        message: `Bonjour ${Reservation.prenom},
        
    Nous vous confirmons la réservation avec Tom,
        Date: ${Reservation.date}
        Heure: ${Reservation.heure}
        Prestation: ${Reservation.prestation}

    A Bientôt,
    Tom-Photo
    `}
}