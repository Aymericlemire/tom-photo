# API HTTP

L'API est servie sur la même origine que le site. Les requêtes avec corps JSON
utilisent `Content-Type: application/json`. Les erreurs renvoient généralement
`{ "error": "message" }`, parfois accompagnées de `fields`. Les routes
administrateur exigent un cookie de session, sauf la connexion et la lecture
de l'état de session. Les modifications vérifient l'origine de la requête.

## Routes publiques

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/health` | Réponse `{ "ok": true }`. |
| GET | `/api/content` | Contenu public complet. |
| POST | `/api/contact` | Enregistre une demande ; réponse 202 et message de notification. |
| GET | `/api/appointments/taken?month=AAAA-MM` | Créneaux occupés, sans données client. |

Le contact attend `name`, `email`, `phone`, `service`, `date`, `time`,
`location`, `message` et, facultativement, `website` vide. La date et l'heure
peuvent être des chaînes vides. Une réponse 202 indique que la demande a été
enregistrée, pas nécessairement que l'e-mail a été envoyé : lire `message`.

## Session

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/admin/session` | Retourne `{ authenticated: boolean }`. |
| POST | `/api/admin/login` | Corps `{ username, password }` ; ouvre la session. |
| POST | `/api/admin/logout` | Ferme la session ; réponse 204. |

## Contenu et demandes

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/admin/content` | Lit le contenu modifiable complet. |
| PUT | `/api/admin/content` | Remplace le contenu complet validé par `contentSchema`. |
| POST | `/api/admin/uploads` | Multipart : `file` et `kind` (`image` ou `video`). |
| GET | `/api/admin/inquiries?page=1` | Liste paginée : `items`, `total`, `page`, `pageCount`. |
| PATCH | `/api/admin/inquiries/:id` | Corps `{ status }` : `new`, `contacted`, `confirmed` ou `closed`. |
| DELETE | `/api/admin/inquiries/:id` | Supprime la demande ; réponse 204. |
| POST | `/api/admin/inquiries/:id/notify` | Corps `{ kind: "confirmation" }` ou `{ kind: "reminder" }`. |
| POST | `/api/admin/reminders/run` | Lance manuellement les rappels. |

La confirmation et les routes de notification peuvent envoyer des e-mails.
La route de rappel automatique n'est pas planifiée dans cette version.

## CRM

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/admin/crm` | Liste et recherche des contacts (`q`, `stage`). |
| POST | `/api/admin/crm` | Crée ou retrouve un contact. |
| PATCH | `/api/admin/crm/:id` | Modifie partiellement un contact. |
| POST | `/api/admin/crm/:id/activities` | Ajoute une note ou une relance. |
| PATCH | `/api/admin/crm/:id/activities/:activityId` | Modifie l'état d'une relance. |
| DELETE | `/api/admin/crm/:id/activities/:activityId` | Supprime une activité. |

## Rendez-vous et devis

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/admin/appointments?month=AAAA-MM` | Liste et statistiques des rendez-vous. |
| POST | `/api/admin/appointments` | Crée un rendez-vous. |
| PATCH | `/api/admin/appointments/:id` | Modifie un rendez-vous. |
| DELETE | `/api/admin/appointments/:id` | Supprime un rendez-vous. |
| PATCH | `/api/admin/appointments/:id/paid` | Corps `{ paid: boolean }`. |
| GET | `/api/admin/quotes?status=...` | Liste et statistiques des devis. |
| GET / PUT | `/api/admin/quote-settings` | Lit ou enregistre les coordonnées professionnelles. |
| GET / POST | `/api/admin/quote-catalog` | Liste ou crée les prestations réutilisables. |
| PUT / DELETE | `/api/admin/quote-catalog/:id` | Modifie ou supprime une prestation du catalogue. |
| POST | `/api/admin/quotes` | Crée un devis. |
| PATCH | `/api/admin/quotes/:id` | Modifie un devis. |
| DELETE | `/api/admin/quotes/:id` | Supprime un devis. |
| GET | `/api/admin/quotes/:id/pdf` | Télécharge le devis PDF ; `?preview=1` l'affiche dans le navigateur. |
| POST | `/api/admin/quotes/:id/send` | Envoie le devis PDF par e-mail. |

Les prix unitaires sont en centimes TTC. `vat_rate` est exprimé en centièmes
de pourcentage (2000 pour 20 %), par ligne. Le HT est arrondi au centime par
ligne ; la TVA est la différence entre le TTC et le HT. Le PDF exige les taux,
les coordonnées professionnelles et du client, une date de validité et les
conditions de paiement. Les anciens devis sans ces informations restent
conservés mais doivent être complétés avant génération.
Dans les statistiques, `amounts` contient le TTC, `amounts_ht` le HT calculable
et `ht_unavailable` le nombre de devis dont les données ne permettent pas ce
calcul, par statut. Ces montants ne prouvent ni facturation ni encaissement.
Les prestations sont copiées dans les lignes des devis : les modifications du
catalogue ne changent pas les devis déjà enregistrés.

## Factures et règlements

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/admin/invoices` | Liste les factures et leurs règlements. |
| POST | `/api/admin/invoices` | Émet une facture de prestation à partir d'un devis accepté. |
| GET | `/api/admin/invoices/:id/pdf` | Télécharge le PDF figé ; `?preview=1` l'affiche. |
| POST | `/api/admin/invoices/:id/payments` | Enregistre un règlement en centimes. |

L'émission exige `quote_id`, `customer_type` (`individual` ou `business`),
`customer_siren`, `purchase_order`, `service_date`, `due_date`,
`discount_terms`, `late_penalties`, `tax_notes`, `additional_terms` et
`service_only: true`. Le SIREN et les pénalités sont requis pour un client
professionnel ; une ligne à 0 % exige un motif. Les dates sont au format
AAAA-MM-JJ. Un seul document est créé par devis et sa numérotation suppose
qu'aucune facture n'a été émise ailleurs. La facture et son PDF sont figés.
Un règlement utilise `amount` (centimes), `paid_on`, `method` et `client_token`
(UUID d'idempotence) ; son montant ne peut dépasser le solde. Réutiliser le
même identifiant et les mêmes données ne crée pas un second règlement.
Les avoirs et corrections ne sont pas pris en charge.
Ce module ne gère pas la facturation électronique ni les déclarations de TVA.

## Comptabilité

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/admin/accounting?year=AAAA` | Synthèse annuelle. |
| GET | `/api/admin/accounting/entries?year=AAAA&type=income` | Liste et résumé des écritures. |
| POST | `/api/admin/accounting/entries` | Crée une écriture. |
| PUT | `/api/admin/accounting/entries/:id` | Remplace une écriture. |
| DELETE | `/api/admin/accounting/entries/:id` | Supprime une écriture. |
| POST | `/api/admin/accounting/receipts` | Multipart : `file` et `kind` (`image` ou `document`). |
| GET | `/api/admin/accounting/receipts/:filename` | Lit un justificatif privé autorisé. |

Les structures et limites exactes des corps métier sont définies dans
`server/validators/schema.js`. Le frontend simplifié inclut un suivi interne
des dépenses, mais pas de comptabilité officielle ni d'interface de planning.
