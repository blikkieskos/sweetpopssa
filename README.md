# Sweet Pops SA — website

A plain static website: one page with no database, no build step and no plugins.
It runs on any web host that serves files: cPanel shared hosting, Netlify, GitHub Pages and so on.

```
SweetPopsSA-Website/
├── index.html        the page (logo + treat pictures are drawn in SVG inside it)
├── css/styles.css    look & feel (brand yellow #F7C916, pink #E6246A)
├── js/config.js      ← EVERYTHING MOM EDITS: WhatsApp no., prices, flavours, About text, photos
├── js/app.js         behaviour: flavour cards, pick-&-mix box, order message
└── images/
    ├── favicon.svg   browser-tab icon
    └── gallery/      put product photos here (then list them in config.js)
```

## Before going live, fill in `js/config.js`

1. **`whatsapp`**: the number that receives orders, in international format with digits only
   (082 123 4567 → `"27821234567"`). Until this is set, the main button reads "Copy my order"
   and customers can only copy their order text.
2. **`price` / `unit`** for each flavour, e.g. `price: 15, unit: "each"`. While `null`, the
   site shows "Price on request" and still takes the order.
3. Optional: `phoneDisplay`, `email`, `area`, `instagram`, `facebook`, `tiktok`, `ordering.note`.
4. Optional: photos. Copy them into `images/gallery/` and list them under `gallery:`. The
   Gallery section and menu link appear automatically.

After editing `config.js`, change `?v=1` to `?v=2` (and so on) on the `config.js` line near
the top of `index.html`, so visitors' browsers pick up the new prices straight away.

## How ordering works

Customers tap **Add to box** on any flavour and adjust quantities. The box picture fills up as they go.
They then enter their name, cell number, date, collect/delivery and notes, and press
**Send order on WhatsApp**. WhatsApp opens with the whole order typed out, ready to send to Mom.
Nothing is paid online. Mom confirms the price and payment on WhatsApp.

The box and the customer's details are remembered in their own browser, so they survive a refresh.

## Publishing (cPanel / FTP hosting)

**Option A: FileZilla (FTP)**
- Host: your hosting server, Port: `21`
- Username and password: your FTP account (it must point at the domain's document root)
- Upload the **contents** of this folder (`index.html`, `css`, `js`, `images`) into the web
  root. That is usually `public_html`, or the folder the FTP account opens in, if it is
  already pointed at the site.

**Option B: cPanel File Manager**
- Open `public_html`, upload `SweetPopsSA-Website.zip`, then right-click it and choose **Extract**,
  and delete the zip afterwards. `index.html` must end up directly inside `public_html`.

If an old site is already in `public_html` (e.g. an `index.php` from WordPress or a builder),
move it into a backup folder first. Otherwise the old home page may load instead.

## Preview locally

```
python -m http.server 8765 --directory SweetPopsSA-Website
```
Then open http://localhost:8765.
