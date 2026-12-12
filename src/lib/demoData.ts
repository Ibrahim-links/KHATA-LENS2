import type { Customer, ShopSettings, Transaction } from "../types";
import { offsetDaysISO } from "./format";

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: "Bismillah Kiryana & General Store",
  ownerName: "Haji Muhammad Akram",
  shopType: "Kiryana",
  phone: "0300-4128890",
  city: "Lahore",
  paymentAccountLabel: "Easypaisa / JazzCash: 0300-4128890",
  hasCompletedOnboarding: false,
};

export function createDemoDataset(): {
  customers: Customer[];
  transactions: Transaction[];
  settings: Partial<ShopSettings>;
} {
  const nowISO = new Date().toISOString();

  const customers: Customer[] = [
    {
      id: "cust_aslam",
      name: "Aslam Khan",
      phone: "0300-4182210",
      notes: "Monthly ration buyer, settles after 5th of month",
      createdAt: offsetDaysISO(-60),
    },
    {
      id: "cust_bilal",
      name: "Bilal Tailor",
      phone: "0321-8451920",
      notes: "Shop next door — tea, sugar, stitching supplies",
      createdAt: offsetDaysISO(-58),
    },
    {
      id: "cust_tariq",
      name: "Tariq Hardware",
      phone: "0333-5521094",
      notes: "Bulk supplies for workers",
      createdAt: offsetDaysISO(-55),
    },
    {
      id: "cust_rashid",
      name: "Haji Rashid",
      phone: "0301-7749201",
      notes: "Family groceries — reliable regular",
      createdAt: offsetDaysISO(-52),
    },
    {
      id: "cust_imran",
      name: "Imran Bakery",
      phone: "0345-6120488",
      notes: "Daily milk, ghee, and flour bags",
      createdAt: offsetDaysISO(-48),
    },
    {
      id: "cust_salman",
      name: "Salman Electrician",
      phone: "0312-9904412",
      notes: "Frequent small credits; follow up on Fridays",
      createdAt: offsetDaysISO(-45),
    },
    {
      id: "cust_farooq",
      name: "Farooq Pharmacy",
      phone: "0322-4091833",
      notes: "Adjacent medical store — clears weekly",
      createdAt: offsetDaysISO(-40),
    },
    {
      id: "cust_kamran",
      name: "Kamran Tea Stall",
      phone: "0302-6671234",
      notes: "Chai Patti, milk cartons, biscuits",
      createdAt: offsetDaysISO(-38),
    },
  ];

  // ~40 transactions across 60 days, including:
  // - 2 deliberate arithmetic mistakes in writtenBalance (Bilal Tailor: off by Rs 500; Tariq Hardware: off by Rs 700 => Rs 1,200 math discrepancy)
  // - 1 deliberate duplicate entry (Imran Bakery: two Rs 1,200 entries within 1 day)
  const rawTx: Array<Omit<Transaction, "id" | "source" | "createdAt">> = [
    // 1. Aslam Khan (Reliable — frequent payments, low balance)
    { customerId: "cust_aslam", date: offsetDaysISO(-56), note: "Atta 20kg + Chini 5kg", credit: 4200, payment: 0 },
    { customerId: "cust_aslam", date: offsetDaysISO(-49), note: "Cash jama", credit: 0, payment: 4200 },
    { customerId: "cust_aslam", date: offsetDaysISO(-41), note: "Cooking oil 5L + Daal", credit: 3400, payment: 0 },
    { customerId: "cust_aslam", date: offsetDaysISO(-34), note: "Partial payment", credit: 0, payment: 2000 },
    { customerId: "cust_aslam", date: offsetDaysISO(-22), note: "Basmati rice 10kg", credit: 2800, payment: 0 },
    { customerId: "cust_aslam", date: offsetDaysISO(-16), note: "Cash received", credit: 0, payment: 2500 },
    { customerId: "cust_aslam", date: offsetDaysISO(-6), note: "Tea + Milk + Biscuits", credit: 1850, payment: 0 },
    { customerId: "cust_aslam", date: offsetDaysISO(-2), note: "Easypaisa jama", credit: 0, payment: 1500 },

    // 2. Bilal Tailor (Watch — includes arithmetic mistake #1: off by Rs 500)
    { customerId: "cust_bilal", date: offsetDaysISO(-54), note: "Sugar + Tea bags for shop", credit: 1600, payment: 0, writtenBalance: 1600 },
    { customerId: "cust_bilal", date: offsetDaysISO(-43), note: "Cash paid", credit: 0, payment: 1000, writtenBalance: 600 },
    { customerId: "cust_bilal", date: offsetDaysISO(-29), note: "Cold drinks + snacks", credit: 2400, payment: 0, writtenBalance: 3000 },
    // Deliberate math mistake: true running balance is 3000 - 500 = 2500, notebook wrote 2000 (Rs 500 discrepancy)
    { customerId: "cust_bilal", date: offsetDaysISO(-18), note: "Partial payment (notebook error)", credit: 0, payment: 500, writtenBalance: 2000 },
    { customerId: "cust_bilal", date: offsetDaysISO(-9), note: "Ghee 3kg + Soap", credit: 1950, payment: 0 },

    // 3. Tariq Hardware (At Risk + Overdue — no payment in 26 days, includes arithmetic mistake #2: off by Rs 700)
    { customerId: "cust_tariq", date: offsetDaysISO(-50), note: "Worker tea & snacks bulk", credit: 3500, payment: 0, writtenBalance: 3500 },
    { customerId: "cust_tariq", date: offsetDaysISO(-39), note: "Paid cash", credit: 0, payment: 1500, writtenBalance: 2000 },
    // Deliberate math mistake: true running balance is 2000 + 2800 = 4800, notebook wrote 4100 (Rs 700 discrepancy)
    { customerId: "cust_tariq", date: offsetDaysISO(-26), note: "Cleaning supplies + oil", credit: 2800, payment: 0, writtenBalance: 4100 },
    { customerId: "cust_tariq", date: offsetDaysISO(-12), note: "Rice + Flour + Spices", credit: 3900, payment: 0 },
    { customerId: "cust_tariq", date: offsetDaysISO(-4), note: "Bottled water crate + tea", credit: 1600, payment: 0 },

    // 4. Haji Rashid (Reliable — quick clearance)
    { customerId: "cust_rashid", date: offsetDaysISO(-47), note: "Monthly home kiryana", credit: 6500, payment: 0 },
    { customerId: "cust_rashid", date: offsetDaysISO(-42), note: "Full cash payment", credit: 0, payment: 6500 },
    { customerId: "cust_rashid", date: offsetDaysISO(-25), note: "Flour 20kg + Oil 10L", credit: 5400, payment: 0 },
    { customerId: "cust_rashid", date: offsetDaysISO(-19), note: "Cash received", credit: 0, payment: 4000 },
    { customerId: "cust_rashid", date: offsetDaysISO(-5), note: "Dry fruit & tea", credit: 2200, payment: 0 },
    { customerId: "cust_rashid", date: offsetDaysISO(-1), note: "Cash jama", credit: 0, payment: 2000 },

    // 5. Imran Bakery (Watch — includes deliberate duplicate entry within 1 day!)
    { customerId: "cust_imran", date: offsetDaysISO(-44), note: "Sugar 15kg", credit: 2400, payment: 0 },
    { customerId: "cust_imran", date: offsetDaysISO(-35), note: "Paid via JazzCash", credit: 0, payment: 2400 },
    { customerId: "cust_imran", date: offsetDaysISO(-20), note: "Cooking oil carton", credit: 4800, payment: 0 },
    { customerId: "cust_imran", date: offsetDaysISO(-11), note: "Partial cash", credit: 0, payment: 2000 },
    // Deliberate duplicate entry: same amount Rs 1,200 within 1 day
    { customerId: "cust_imran", date: offsetDaysISO(-8), note: "Milk & maida bags", credit: 1200, payment: 0 },
    { customerId: "cust_imran", date: offsetDaysISO(-7), note: "Milk & maida bags", credit: 1200, payment: 0 },

    // 6. Salman Electrician (At Risk + Overdue — no payment in 22 days)
    { customerId: "cust_salman", date: offsetDaysISO(-36), note: "Ration & tea", credit: 2100, payment: 0 },
    { customerId: "cust_salman", date: offsetDaysISO(-22), note: "Partial jama", credit: 0, payment: 600 },
    { customerId: "cust_salman", date: offsetDaysISO(-15), note: "Atta + Ghee + Daal", credit: 2750, payment: 0 },
    { customerId: "cust_salman", date: offsetDaysISO(-3), note: "Cold drinks + biscuits", credit: 950, payment: 0 },

    // 7. Farooq Pharmacy (Reliable — settles fast)
    { customerId: "cust_farooq", date: offsetDaysISO(-32), note: "Mineral water + tissue boxes", credit: 1800, payment: 0 },
    { customerId: "cust_farooq", date: offsetDaysISO(-28), note: "Cash received", credit: 0, payment: 1800 },
    { customerId: "cust_farooq", date: offsetDaysISO(-14), note: "Tea + Sugar + Cups", credit: 1450, payment: 0 },
    { customerId: "cust_farooq", date: offsetDaysISO(-10), note: "Cash received", credit: 0, payment: 1450 },
    { customerId: "cust_farooq", date: offsetDaysISO(-3), note: "Juice cartons + water", credit: 1100, payment: 0 },

    // 8. Kamran Tea Stall (Overdue — no payment in 17 days)
    { customerId: "cust_kamran", date: offsetDaysISO(-33), note: "Chai patti 5kg + Chini", credit: 4600, payment: 0 },
    { customerId: "cust_kamran", date: offsetDaysISO(-17), note: "Cash jama", credit: 0, payment: 2200 },
    { customerId: "cust_kamran", date: offsetDaysISO(-10), note: "Milk cartons + Rusk", credit: 3100, payment: 0 },
  ];

  const transactions: Transaction[] = rawTx.map((tx, idx) => ({
    ...tx,
    id: `demo_tx_${String(idx + 1).padStart(2, "0")}`,
    source: "demo",
    createdAt: new Date(Date.now() - (rawTx.length - idx) * 60000).toISOString(),
  }));

  return {
    customers,
    transactions,
    settings: {
      shopName: "Bismillah Kiryana & General Store",
      ownerName: "Haji Muhammad Akram",
      shopType: "Kiryana",
      phone: "0300-4128890",
      city: "Lahore",
    },
  };
}
