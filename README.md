# Sweet Pops SA — website

A plain static website: one page with no database, no build step and no plugins.
It runs on any web host that serves files: cPanel shared hosting, Netlify, GitHub Pages and so on.

```
SweetPopsSA-Website/
├── index.html        the page (logo + treat pictures are drawn in SVG inside it)
├── css/styles.css    look & feel (brand yellow #F7C916, pink #E6246A)
├── admin.html        Mom's admin page, password-locked: treats, photos, stock & prices (saves via GitHub)
├── data/catalog.json the treat list: names, groups, prices, stock, photos (written by admin.html)
├── data/stock.json   older stock & prices file, only used until catalog.json exists
├── data/admin-key.json  the GitHub website key, encrypted with the admin password (written by admin.html)
├── images/uploads/   photos uploaded on the admin page (written by admin.html)
├── js/config.js      ← site settings: WhatsApp no., About text, gallery, the starting treat list
├── js/app.js         behaviour: flavour cards, pick-&-mix box, order message
├── js/admin.js       behaviour of the admin page
└── images/
    ├── favicon.svg   browser-tab icon
    └── gallery/      put product photos here (then list them in config.js)
```

## Before going live, fill in `js/config.js`

1. **`whatsapp`**: the number that receives orders, in international format with digits only
   (082 123 4567 → `"27821234567"`). Until this is set, the main button reads "Copy my order"
   and customers can only copy their order text.
2. **`price` / `unit`** for each flavour, e.g. `price: 15, unit: "each"`. While `null`, the
   site shows "Price on request" and still takes the order. (These are only the starting prices:
   once `data/stock.json` exists, the prices set on the admin page win.)
3. Optional: `phoneDisplay`, `email`, `area`, `instagram`, `facebook`, `tiktok`, `ordering.note`.
   `showNumber: false` keeps the WhatsApp number off the page (the WhatsApp buttons still work).
4. Optional: photos. Copy them into `images/gallery/` and list them under `gallery:`. The
   Gallery section and menu link appear automatically.

After editing `config.js`, change `?v=1` to `?v=2` (and so on) on the `config.js` line near
the top of `index.html`, so visitors' browsers pick up the new prices straight away.

## Treats, photos & stock: the admin page (for Mom)

`admin.html` (e.g. https://sweeetpops.co.za/admin.html) opens only with the **admin password**. It
lists every treat with its picture, name, price and **Qty**, plus an **In stock / Out of stock**
switch. Mom types quantities and prices or flips switches, then taps **Save changes**. The page saves
`data/catalog.json` in the GitHub repo, and GitHub Pages republishes it in about a minute.

- **Add a new treat** / **Edit** opens the treat editor: photo, name, group (or a new group), position
  in the group, price and what it's for, a label on the picture, description, "what's inside", and
  **Hide from the website**. There's also **Delete treat**. "Done" puts the change in the list, and
  **Save changes** puts everything on the website.
- **Photos** are scaled down in the browser to about 1200px JPEGs (usually 100–300 KB) and saved to
  `images/uploads/` in the repo. Both the GitHub copy and sweeetpops.co.za load them from GitHub
  Pages (`stock.base` in `js/config.js`), so uploaded photos never need an FTP upload.
- The website reads `data/catalog.json` on every visit, and it **replaces** the treat list in
  `js/config.js`. Before Mom's first save the admin page starts from `js/config.js` + `data/stock.json`.
  Groups with no treats left are removed when saving.
- **Qty:** empty = not counting. A number = how many are left: customers can't put more than that in
  their box, and at 5 or fewer the card says "Only 3 left". At **0** (or with the switch off) the treat
  shows "Out of stock" and can't be added. The site **doesn't count WhatsApp orders by itself**, so Mom
  lowers the Qty after confirming an order.
- **One-time setup (Mike):** saving needs a "website key", a GitHub *fine-grained personal
  access token*. Create one at https://github.com/settings/personal-access-tokens/new with these settings:
  - Repository access: **Only select repositories → sweetpopssa**
  - Permissions: **Contents → Read and write**
  - The longest expiry offered

  Then open `admin.html`. The first time it shows **Set up the admin page**: paste the key, choose an
  admin password (8+ characters; a few words work well), and tap **Save**. The page encrypts the key in
  the browser with the password (PBKDF2-SHA256, 600,000 rounds → AES-256-GCM) and saves only the locked
  copy as `data/admin-key.json`. The plain key never goes into the repo. After that, any phone just
  needs the password. "Keep me signed in on this phone" remembers it until **Lock** is tapped or the
  password changes.
- **Change password** (link at the bottom of the admin page) re-locks the key with a new password, and
  every phone has to type the new one. **Replace website key** is for when the GitHub key expires: the
  page says so, and Mike pastes a new key there.
- Pick a password that isn't easy to guess. The locked key is public in the repo, so a weak password
  could be cracked offline. The key itself can only change files in this one repo.
- If the site moves to other hosting (e.g. Afrihost), the treat list and photos still come from the
  GitHub copy (`stock.base` in `js/config.js`), so the admin page keeps working unchanged. Only
  changes to the site's own files (index.html, css, js) need an FTP upload.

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
