export const siteConfig = {
  name: "Taco Queen",
  tagline: "By Los Tacos Famous",
  established: "2024",
  description: "Authentic tacos, fresh ingredients, and bold flavors.",
  url: "https://tacoqueen.com", // Ajustar al dominio final
  phone: "+1 (XXX) XXX-XXXX",
  email: "hola@tacoqueen.com",
  address: "Dirección del local",
  mapUrl: "https://maps.google.com/",
  hours: {
    weekdays: "Mon–Thu: 10:00 AM – 9:00 PM",
    weekend: "Fri–Sun: 10:00 AM – 11:00 PM",
  },
  social: {
    instagram: "https://instagram.com/",
    facebook: "https://facebook.com/",
    tiktok: "https://tiktok.com/",
  },
} as const;

export type SiteConfig = typeof siteConfig;
