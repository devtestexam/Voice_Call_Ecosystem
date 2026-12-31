import type { CatalogItem } from "./types";

const img = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1000&q=80`;

// Shown when Google Sheets is not configured yet — replace with your own catalog.
export const SAMPLE_CATALOG: CatalogItem[] = [
  { id: "C-101", title: "Starter Plan", category: "Subscription", price: 49, image: img("photo-1551288049-bebda4e38f71"), description: "Everything a small team needs to get the AI agent answering calls in a day.", tags: ["Setup included", "1 agent"], status: "Available" },
  { id: "C-102", title: "Growth Plan", category: "Subscription", price: 149, image: img("photo-1460925895917-afdab827c52f"), description: "Higher call volume, multiple languages and custom voice branding.", tags: ["Multi-language", "Priority support"], status: "Available" },
  { id: "C-103", title: "Enterprise Plan", category: "Subscription", price: 499, image: img("photo-1552664730-d307ca884978"), description: "Unlimited agents across every line of business, with a dedicated success manager.", tags: ["Unlimited agents", "Dedicated manager"], status: "Available" },
  { id: "C-104", title: "Onboarding Sprint", category: "Service", price: 999, image: img("photo-1600880292203-757bb62b4baf"), description: "Our team scripts, trains and launches your agent in two weeks.", tags: ["Done-for-you", "2 week launch"], status: "Available" },
  { id: "C-105", title: "Custom Voice Design", category: "Add-on", price: 299, image: img("photo-1573497019940-1c28c88b4f3e"), description: "A bespoke voice and personality that matches your brand.", tags: ["Brand voice"], status: "Available" },
  { id: "C-106", title: "Analytics Add-on", category: "Add-on", price: 99, image: img("photo-1551434678-e076c223a692"), description: "Call insights, sentiment and conversion tracking on every conversation.", tags: ["Dashboards", "Insights"], status: "Available" },
];
