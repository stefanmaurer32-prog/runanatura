const currencyFormat = new Intl.NumberFormat('de-CH', {
  style: 'currency', currency: 'CHF', minimumFractionDigits: 2, maximumFractionDigits: 2
});
const percentFormat = new Intl.NumberFormat('de-CH', { style: 'percent', maximumFractionDigits: 1 });

export const money = (rappen: number) => currencyFormat.format(rappen / 100);
export const percentage = (value: number) => percentFormat.format(value / 100);
