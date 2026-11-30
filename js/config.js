/* =====================================================================
   SWEET POPS SA — SITE SETTINGS
   ---------------------------------------------------------------------
   Site settings live in THIS file: contact details, flavours, starting
   prices, the About text and gallery photos.
   Day-to-day STOCK and PRICES are changed on the admin page (admin.html).
   Edit the text between the "quotes", save, and re-upload this file.
   (Then bump ?v= on the config.js line in index.html, e.g. ?v=3 -> ?v=4)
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

    // false = don't print the number on the site (the WhatsApp buttons still work;
    // WhatsApp itself shows the number once a customer opens the chat).
    showNumber: false,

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

  // Bump this number after replacing pictures in images/photos, so visitors see the new ones.
  photoVersion: 2,

  // STOCK & PRICES — Mom changes these on the admin page (admin.html), which saves
  // data/stock.json in the GitHub repo. The website reads that file on every visit:
  // its prices win over the prices below, and "out of stock" treats can't be ordered.
  stock: {
    repo: "blikkieskos/sweetpopssa",
    branch: "main",
    // Where the admin page's files are published (GitHub Pages). The treat list it
    // saves (data/catalog.json) and uploaded photos (images/uploads/) load from here,
    // so they show on any host without re-uploading.
    base: "https://blikkieskos.github.io/sweetpopssa/",
    catalogPath: "data/catalog.json",
    path: "data/stock.json",
    url: "https://blikkieskos.github.io/sweetpopssa/data/stock.json",
    // The admin password lock: the GitHub website key, encrypted with the admin password.
    lockPath: "data/admin-key.json",
    lockUrl: "https://blikkieskos.github.io/sweetpopssa/data/admin-key.json"
  },

  // Filter buttons above the flavours (only categories that have treats are shown).
  categories: [
    { id: "all",     label: "All treats" },
    { id: "pops",    label: "Candy Pops" },
    { id: "wrapped", label: "Wrapped Treats" },
    { id: "boxes",   label: "Gift Boxes" },
    { id: "oreo",    label: "Oreo Dips" },
    { id: "bark",    label: "Chocolate Bark" },
    { id: "chocolates", label: "Chocolates" },
    { id: "bars",    label: "Mini Bars" }
  ],

  /* -------------------------------------------------------------------
     TREATS — the starting list. Once Mom saves treats on the admin page, the
     website uses data/catalog.json instead and this list is only a fallback.
     price    : a number like 15 or 12.50 — or null to show "Price on request"
     unit     : what the price is for, e.g. "each", "per box", "pack of 6"
     badge    : little label on the card ("" for none)
     includes : (optional) list of what's inside — used for boxes
     photo    : (optional) a real photo, e.g. "images/photos/flower-pops.jpg".
                When set, the photo replaces the drawing.
     art      : drawing used when there is no photo — pop-flower, pop-heart,
                pop-monster, pop-choc, oreo-holly, pretzel, reindeer, nutbar,
                giftbox, happybox, oreo-dark, oreo-white, oreo-pink,
                bark-classic, bark-nut, bark-fruit, minibars
     ------------------------------------------------------------------- */
  products: [
    // ---- Candy Pops: R15 each, mix & match ----
    {
      id: "flower-oreo-pops",
      name: "Flower Oreo Pops",
      category: "pops",
      badge: "Mix & match",
      art: "pop-flower",
      photo: "images/photos/flower-oreo-pops.jpg",
      description: "Sweet little treats on a stick: Oreo pops in a candy coating, decorated with sugar flowers and gold sprinkles.",
      price: 15,
      unit: "each"
    },
    {
      id: "sweetheart-pops",
      name: "Sweetheart Pops",
      category: "pops",
      badge: "Mix & match",
      art: "pop-heart",
      photo: "images/photos/sweetheart-pops.jpg",
      description: "Candy-coated pops topped with a chocolate heart and a drizzle of white chocolate.",
      price: 15,
      unit: "each"
    },
    {
      id: "monster-munch-pops",
      name: "Monster Munch Pops",
      category: "pops",
      badge: "Mix & match",
      art: "pop-monster",
      photo: "images/photos/monster-munch-pops.jpg",
      description: "Cheeky little monsters on a stick, with googly eyes and a sweetie nose. A hit with kids.",
      price: 15,
      unit: "each"
    },
    {
      id: "christmas-oreo-pops",
      name: "Christmas Oreo Pops",
      category: "pops",
      badge: "Christmas",
      art: "pop-choc",
      photo: "images/photos/christmas-oreo-pops.jpg",
      description: "Oreo pops on a stick, dipped in white chocolate and decorated with festive toppers, gold glitter and colourful sprinkles: holly, candy canes, presents, baubles and snowflakes.",
      price: null,
      unit: "each"
    },

    // ---- Individually wrapped treats: R20 each ----
    {
      id: "chocolate-oreo-pops",
      name: "Chocolate Oreo Pops",
      category: "wrapped",
      badge: "",
      art: "pop-choc",
      photo: "images/photos/chocolate-oreo-pops.jpg",
      description: "Oreos on a stick, dipped in chocolate and finished with gold sprinkles, sugar flowers or festive sprinkles. Individually wrapped.",
      price: 20,
      unit: "each"
    },
    {
      id: "holly-oreos",
      name: "Holly Oreos",
      category: "wrapped",
      badge: "Christmas",
      art: "oreo-holly",
      photo: "images/photos/holly-oreos.jpg",
      description: "Chocolate-dipped Oreos topped with a sugar holly decoration. Individually wrapped.",
      price: 20,
      unit: "each"
    },
    {
      id: "pretzel-surprises",
      name: "Pretzel Marshmallow Surprises",
      category: "wrapped",
      badge: "",
      art: "pretzel",
      photo: "images/photos/pretzel-surprises.jpg",
      description: "Crunchy pretzels with marshmallow and chocolate, topped with sprinkles. Wrapped in a paper case.",
      price: 20,
      unit: "each"
    },
    {
      id: "reindeer-pretzels",
      name: "Reindeer Pretzel Sticks",
      category: "wrapped",
      badge: "Christmas",
      art: "reindeer",
      photo: "images/photos/reindeer-pretzels.jpg",
      description: "Pretzel sticks dipped in chocolate, with candy eyes and a bright red nose.",
      price: 20,
      unit: "each"
    },
    {
      id: "chocolate-nut-bars",
      name: "Chocolate Nut Bars",
      category: "wrapped",
      badge: "",
      art: "nutbar",
      photo: "images/photos/chocolate-nut-bars.jpg",
      description: "Chocolate bars packed with peanuts and pecans. Individually wrapped.",
      price: 20,
      unit: "each"
    },

    // ---- Gift boxes ----
    {
      id: "gift-box",
      name: "Gift Box",
      category: "boxes",
      badge: "Gift idea",
      art: "giftbox",
      photo: "images/photos/gift-box.jpg",
      description: "Hand-made chocolates and dipped Oreos, packed in a kraft gift box.",
      includes: [
        "2 × Chocolate with nuts",
        "3 × Chocolate Oreos",
        "1 × Strawberry Oreo chocolate treat",
        "2 × Chocolate shells",
        "2 × White chocolate hearts with nuts"
      ],
      price: 85,
      unit: "per box"
    },
    {
      id: "little-box-of-happiness",
      name: "Little Box of Happiness",
      category: "boxes",
      badge: "Gift idea",
      art: "happybox",
      photo: "images/photos/little-box-of-happiness.jpg",
      description: "A bigger box of dipped treats, perfect as a gift.",
      includes: [
        "2 × Oreos dipped in chocolate",
        "2 × Double cookies dipped in chocolate",
        "1 × Chocolate peanut bar",
        "4 × Pretzel marshmallow surprises with chocolate"
      ],
      price: 120,
      unit: "per box"
    },

    // ---- Added 30 Nov 2026 from Mom's photos (prices to be set on the admin page) ----
    {
      id: "christmas-oreos",
      name: "Christmas Oreos",
      category: "oreo",
      badge: "Christmas",
      art: "oreo-holly",
      photo: "images/photos/christmas-oreos.jpg",
      description: "Oreos dipped in milk or white chocolate and topped with festive sugar decorations: Santa, holly, stockings, gingerbread men, bells and presents.",
      price: null,
      unit: "each"
    },
    {
      id: "chocolate-hearts",
      name: "Chocolate Hearts",
      category: "chocolates",
      badge: "New",
      art: "pop-heart",
      photo: "images/photos/chocolate-hearts.jpg",
      description: "Little chocolate hearts in milk chocolate and pink, drizzled with white chocolate and finished with colourful sprinkles.",
      price: null,
      unit: "each"
    },

    // ---- From the first menu (prices still to confirm) ----
    {
      id: "oreo-dip",
      name: "Oreo Dip",
      category: "oreo",
      badge: "",
      art: "oreo-dark",
      description: "Whole Oreos hand-dipped in smooth chocolate. Simple, iconic, dangerously good.",
      price: null,
      unit: ""
    },
    {
      id: "oreo-white",
      name: "Oreo White Choc Dip",
      category: "oreo",
      badge: "",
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
      badge: "",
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
      badge: "",
      art: "minibars",
      description: "Small chocolate bars made in-house — smooth, rich, and perfect for gifting or party favours.",
      price: null,
      unit: ""
    }
  ],

  // About section — one string per paragraph.
  about: [
    "Sweet Pops SA is a small, home-grown treat business. Everything is hand-made: Oreos dipped and decorated by hand, candy pops on a stick, and gift boxes packed with love.",
    "Birthday, baby shower, Christmas, party favours or just a little something for yourself — pick your favourites, mix them up, and we'll make it special."
  ],

  /* -------------------------------------------------------------------
     GALLERY — put photos in the images/photos folder, then list them:
       { src: "images/photos/gift-box.jpg", caption: "Gift Box" },
     The Gallery section stays hidden until at least one photo is listed.
     ------------------------------------------------------------------- */
  gallery: [
    { src: "images/photos/gallery-christmas-oreo-pops.jpg", caption: "Christmas Oreo Pops" },
    { src: "images/photos/gallery-christmas-oreos.jpg", caption: "Christmas Oreos" },
    { src: "images/photos/gallery-chocolate-hearts.jpg", caption: "Chocolate hearts" },
    { src: "images/photos/gallery-candy-pops.jpg",      caption: "Candy Pops – mix & match" },
    { src: "images/photos/gallery-pop-flower.jpg",      caption: "Chocolate Oreo Pop with sugar flowers" },
    { src: "images/photos/gallery-happiness-box.jpg",   caption: "Little Box of Happiness" },
    { src: "images/photos/gallery-pop-festive.jpg",     caption: "Festive Oreo Pop" },
    { src: "images/photos/gallery-wrapped-treats.jpg",  caption: "Wrapped treats" },
    { src: "images/photos/gallery-pop-butterfly.jpg",   caption: "Oreo Pop with butterfly" },
    { src: "images/photos/gallery-chocolate-bars.jpg",  caption: "Chocolate bars" },
    { src: "images/photos/gallery-treat-table.jpg",     caption: "A table full of treats" }
  ]
};
