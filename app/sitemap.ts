import type { MetadataRoute } from "next";
import { siteConfig } from "@/data/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteConfig.url, lastModified: new Date(), priority: 1 },
    { url: `${siteConfig.url}/menu`, lastModified: new Date(), priority: 0.8 },
    {
      url: `${siteConfig.url}/refunds-and-returns`,
      lastModified: new Date(),
      priority: 0.5,
    },
  ];
}
