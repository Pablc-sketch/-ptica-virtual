import { demoBackend } from "./demo";
import { isDemo } from "./mode";
import { storeBackend } from "./store";
import type { CheckoutBackend } from "./types";

export const getCheckout = (): CheckoutBackend => (isDemo() ? demoBackend : storeBackend);
