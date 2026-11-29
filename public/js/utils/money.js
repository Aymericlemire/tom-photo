// Convertit une saisie décimale en centimes ou en centièmes de pourcentage.
export function decimalToInteger(value) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error('Saisissez un montant ou un taux valide avec deux décimales au maximum.');
  const result = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  if (!Number.isSafeInteger(result)) throw new Error('Le montant ou le taux est trop élevé.');
  return result;
}
