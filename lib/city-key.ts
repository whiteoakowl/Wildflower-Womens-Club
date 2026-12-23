/** "St. Louis", "Saint Louis" and "st louis " are one place. */
export const cityKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').trim().replace(/\s+/g, ' ').replace(/^(saint|sainte|mount|fort) /, (_, w) => ({ saint: 'st ', sainte: 'ste ', mount: 'mt ', fort: 'ft ' })[w as string]!);
