export const siteConfig = {
  name: "Taco Queen",
  tagline: "By Los Tacos Famous",
  established: "2024",
  description: "Authentic tacos, fresh ingredients, and bold flavors.",
  url: "https://tacosqueens.com",
  phone: "(346) 404-5318",
  tacoStandPhone: "(346) 807-2132",
  cateringPhone: "(346) 404-5318",
  email: "hola@tacosqueens.com",
  address: "Dirección del local",
  mapUrl:
    "https://www.google.com/maps/place/Taco+Queen/@29.8951272,-95.7067271,17z/data=!4m14!1m7!3m6!1s0x8640d7002930c7f7:0x3b52c1fd08c2893a!2sTaco+Queen!8m2!3d29.8951272!4d-95.7041522!16s%2Fg%2F11yvs3yhbp!3m5!1s0x8640d7002930c7f7:0x3b52c1fd08c2893a!8m2!3d29.8951272!4d-95.7041522!16s%2Fg%2F11yvs3yhbp?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D",
  hours: {
    days: "Monday - Sunday",
    time: "3:00 PM - 11:00 PM",
    weekdays: "Mon–Thu: 3:00 PM – 11:00 PM",
    weekend: "Fri–Sun: 3:00 PM – 11:00 PM",
    daily: "Mon–Sun: 3:00 PM – 11:00 PM",
  },
  social: {
    instagram: "https://www.instagram.com/tacoqueen_by_los_tacos/",
    facebook: "https://facebook.com/",
    tiktok: "https://www.tiktok.com/@tacoqueen_1",
  },
} as const;

export type SiteConfig = typeof siteConfig;
