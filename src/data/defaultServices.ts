export interface DefaultServiceSeed {
  name: string;
  nameUr: string;
  category: string;
  price: number;
  discount: number;
  durationMinutes: number;
  imageUrl?: string;
}

export const SERVICE_IMAGES = {
  bridal: '/src/assets/images/service_bridal_makeup_1797838457808.jpg',
  facial: '/src/assets/images/service_facial_spa_1797838458006.jpg',
  hair: '/src/assets/images/service_hair_styling_1797838457774.jpg',
  mehndi: '/src/assets/images/service_mehndi_art_1797838456059.jpg',
  hero: '/src/assets/images/salon_login_hero_1797838456294.jpg',
};

export const DEFAULT_SERVICES: DefaultServiceSeed[] = [
  { name: 'Facial', nameUr: 'فیشل', category: 'Skincare', price: 2500, discount: 0, durationMinutes: 45, imageUrl: SERVICE_IMAGES.facial },
  { name: 'Whitening Facial', nameUr: 'وائٹننگ فیشل', category: 'Skincare', price: 4000, discount: 0, durationMinutes: 60, imageUrl: SERVICE_IMAGES.facial },
  { name: 'Hair Rebonding', nameUr: 'ہیئر ری بانڈنگ', category: 'Hair', price: 12000, discount: 0, durationMinutes: 180, imageUrl: SERVICE_IMAGES.hair },
  { name: 'Hair Styling', nameUr: 'ہیئر اسٹائلنگ', category: 'Hair', price: 2000, discount: 0, durationMinutes: 45, imageUrl: SERVICE_IMAGES.hair },
  { name: 'Hair Cutting', nameUr: 'ہیئر کٹنگ', category: 'Hair', price: 1200, discount: 0, durationMinutes: 30, imageUrl: SERVICE_IMAGES.hair },
  { name: 'Party Makeup', nameUr: 'پارٹی میک اپ', category: 'Makeup', price: 5000, discount: 0, durationMinutes: 60, imageUrl: SERVICE_IMAGES.bridal },
  { name: 'Bridal Makeup', nameUr: 'برائیڈل میک اپ', category: 'Bridal', price: 28000, discount: 0, durationMinutes: 180, imageUrl: SERVICE_IMAGES.bridal },
  { name: 'Waleema Makeup', nameUr: 'ولیمہ میک اپ', category: 'Bridal', price: 22000, discount: 0, durationMinutes: 150, imageUrl: SERVICE_IMAGES.bridal },
  { name: 'Nikah Makeup', nameUr: 'نکاح میک اپ', category: 'Bridal', price: 18000, discount: 0, durationMinutes: 120, imageUrl: SERVICE_IMAGES.bridal },
  { name: 'Mehndi', nameUr: 'مہندی', category: 'Henna', price: 3500, discount: 0, durationMinutes: 90, imageUrl: SERVICE_IMAGES.mehndi },
  { name: 'Wax', nameUr: 'ویکس', category: 'Body Care', price: 1800, discount: 0, durationMinutes: 45 },
  { name: 'Threading', nameUr: 'تھریڈنگ', category: 'Grooming', price: 300, discount: 0, durationMinutes: 15 },
  { name: 'Bleach', nameUr: 'بلیچ', category: 'Skincare', price: 800, discount: 0, durationMinutes: 25, imageUrl: SERVICE_IMAGES.facial },
  { name: 'Hair Color', nameUr: 'ہیئر کلر', category: 'Hair', price: 6500, discount: 0, durationMinutes: 90, imageUrl: SERVICE_IMAGES.hair },
];
