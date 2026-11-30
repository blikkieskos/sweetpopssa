/* =====================================================================
   SWEET POPS SA — SITE SETTINGS
   ---------------------------------------------------------------------
   Everything Mom is likely to change lives in THIS file:
   contact details, prices, flavours, the About text and gallery photos.
   Edit the text between the "quotes", save, and re-upload this file.
   ===================================================================== */

window.SWEETPOPS = {

  business: {
    name: "Sweet Pops SA",

    // WhatsApp number that receives orders — international format, digits only.
    // e.g. 082 123 4567  ->  "27821234567"
    // Leave "" until you have it (customers can still copy their order text).
    whatsapp: "27688349757",

    // How the number is shown on the site, e.g. "082 123 4567" (optional).
    phoneDisplay: "068 834 9757",

    // Optional second way to order, e.g. "orders@sweetpops.co.za".
    email: "",

    // Where you are based, e.g. "Centurion, Gauteng" (shown in Contact + footer).
    area: "",

    // Full links to social pages (optional) — leave "" to hide.
    instagram: "",
    facebook: "",
    tiktok: ""
  },

  ordering: {
    // true = show "Delivery" on the order form; false = collection only.
    delivery: true,

    // Small print under the order buttons (optional).
    // e.g. "Please order at least 3 days before your event."
    note: ""
  },

  currency: "R",

  // Filter buttons above the flavours.
  categories: [
    { id: "all",  label: "All treats" },
    { id: "oreo", label: "Oreo Dips" },
    { id: "bark", label: "Chocolate Bark" },
    { id: "bars", label: "Mini Bars" }
  ],

  /* -------------------------------------------------------------------
     FLAVOURS
     price : a number like 15 or 12.50 — or null to show "Price on request"
     unit  : what the price is for, e.g. "each", "per 100g", "pack of 6"
     badge : little pink label on the card ("" for none)
     art   : picture to use — oreo-dark, oreo-white, oreo-pink,
             bark-classic, bark-nut, bark-fruit, minibars
     ------------------------------------------------------------------- */
  products: [
    {
      id: "oreo-dip",
      name: "Oreo Dip",
      category: "oreo",
      badge: "Best Seller",
      art: "oreo-dark",
      description: "Whole Oreos hand-dipped in smooth chocolate. Simple, iconic, dangerously good.",
      price: null,
      unit: ""
    },
    {
      id: "oreo-white",
      name: "Oreo White Choc Dip",
      category: "oreo",
      badge: "Fan Fave",
      art: "oreo-white",
      description: "Oreos dipped in creamy white chocolate. Sweet, crunchy, totally addictive.",
      price: null,
      unit: ""
    },
    {
      id: "oreo-pink",
      name: "Oreo Pink Dip",
      category: "oreo",
      badge: "",
      art: "oreo-pink",
      description: "Oreos dipped in pink candy melt — perfect for birthdays and baby showers.",
      price: null,
      unit: ""
    },
    {
      id: "bark-classic",
      name: "Chocolate Bark – Classic",
      category: "bark",
      badge: "",
      art: "bark-classic",
      description: "Rich dark or milk chocolate bark broken into rustic pieces. Clean, indulgent, and very shareable.",
      price: null,
      unit: ""
    },
    {
      id: "bark-nut-seed",
      name: "Chocolate Bark – Nut & Seed",
      category: "bark",
      badge: "Popular",
      art: "bark-nut",
      description: "Chocolate bark loaded with mixed nuts and seeds. A little crunch, a lot of flavour.",
      price: null,
      unit: ""
    },
    {
      id: "bark-fruit-nut",
      name: "Chocolate Bark – Fruit & Nut",
      category: "bark",
      badge: "",
      art: "bark-fruit",
      description: "Chocolate bark with dried fruit and nuts. Sweet, tangy, and totally moreish.",
      price: null,
      unit: ""
    },
    {
      id: "mini-bars",
      name: "Mini Chocolate Bars",
      category: "bars",
      badge: "New!",
      art: "minibars",
      description: "Small chocolate bars made in-house — smooth, rich, and perfect for gifting or party favours.",
      price: null,
      unit: ""
    }
  ],

  // About section — one string per paragraph.
  about: [
    "Sweet Pops SA is a small, home-grown treat business. Every Oreo is hand-dipped, our chocolate bark is broken into rustic pieces, and our mini chocolate bars are made in-house.",
    "Birthday, baby shower, party favours or just a little something for yourself — pick your favourites, mix them up, and we'll make it special."
  ],

  /* -------------------------------------------------------------------
     GALLERY — put photos in the images/gallery folder, then list them:
       { src: "images/gallery/pink-party-box.jpg", caption: "Pink party box" },
     The Gallery section stays hidden until at least one photo is listed.
     ------------------------------------------------------------------- */
  gallery: [
  ]
};
