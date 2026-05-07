import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  password_hash: text("password_hash").notNull(),
  role: text("role").notNull(),
  name: text("name").notNull(),
  status: text("status").default("pending"),
  created_at: timestamp("created_at").defaultNow(),
});

export const properties = pgTable("properties", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  price: integer("price"),
  city: text("city").notNull(),
  phone: text("phone").notNull(),
  owner_id: text("owner_id").notNull(),
  owner_name: text("owner_name").notNull(),
  sector: text("sector"),
  rooms: integer("rooms"),
  property_type: text("property_type"),
  condition: text("condition"),
  status: text("status"),
  notes: text("notes"),
  created_at: timestamp("created_at").defaultNow(),
  updated_at: timestamp("updated_at"),
});

export const propertyUnits = pgTable("property_units", {
  id: text("id").primaryKey(),
  property_id: text("property_id").notNull(),
  label: text("label").notNull(),
  status: text("status").notNull(),
  rooms: integer("rooms"),
});
