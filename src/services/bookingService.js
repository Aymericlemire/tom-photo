export function checkReservation(Reservation) {

    if ( 
        !Reservation.nom||
        !Reservation.prenom||
        !Reservation.email||
        !Reservation.date||
        !Reservation.heure||
        !Reservation.prestation 
    ){
    return "Réservation incomplète";
   }
 
   {
    return "Réservation validée !";
   }
}
