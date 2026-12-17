export const storeLinks = {
  whatsapp: 'https://wa.me/5511960960109',
  shopee: 'https://shopee.com.br/forgestorebr',
};

export const channels = {
  shopee: 'Shopee',
  mercadoLivre: 'Mercado Livre',
};

export const media = (file) => import.meta.env.BASE_URL + 'media/' + file;

export function getListings(product, variant) {
  return Object.entries(channels).flatMap(([key, name]) => {
    const url = variant?.listings?.[key] ?? product.listings?.[key];
    return url ? [{ key, name, url }] : [];
  });
}
