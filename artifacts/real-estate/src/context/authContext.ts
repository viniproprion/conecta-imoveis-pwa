import { createContext } from "react";

export interface User {
  id: string;
  email: string;
  name: string;
  role: "owner" | "agent" | "admin";
  status?: string;
  forcePasswordChange?: boolean;
  phone?: string;
}

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, password: string, name: string, role: "owner" | "agent", phone: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | null>(null);
