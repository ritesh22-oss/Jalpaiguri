import type { ProductVisualFamily } from '../types/commerce';

export interface ProductTaxonomyType {
  id: string;
  categoryId: string;
  subcategoryId: string;
  label: string;
  visualFamily: ProductVisualFamily;
  regulated?: boolean;
}

const types = (categoryId: string, subcategoryId: string, visualFamily: ProductVisualFamily, labels: string, regulated = false): ProductTaxonomyType[] =>
  labels.split('|').map(label => ({
    id: `${subcategoryId}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`.replace(/-+$/, ''),
    categoryId, subcategoryId, label, visualFamily, ...(regulated ? { regulated: true } : {}),
  }));

export const PRODUCT_TAXONOMY: ProductTaxonomyType[] = [
  ...types('grocery', 'grains-flour', 'flexible_bag', 'Rice|Basmati rice|Govindobhog rice|Brown rice|Atta|Whole wheat flour|Maida|Besan|Suji|Poha|Flattened rice|Oats|Rolled oats|Cereal|Corn flakes|Millet|Ragi flour|Sattu|Semolina|Barley|Quinoa|Rice flour|Multigrain flour'),
  ...types('grocery', 'dal-pulses', 'transparent_pulse_bag', 'Masoor dal|Whole masoor|Moong dal|Whole green moong|Toor dal|Chana dal|Urad dal|Whole urad|Rajma|Chickpeas|Kabuli chana|Kala chana|Black-eyed peas|Moth beans|Lobia|Peas|Soybeans|Mixed pulses'),
  ...types('grocery', 'oil-ghee', 'oil_bottle', 'Mustard oil|Sunflower oil|Soybean oil|Rice bran oil|Olive oil|Groundnut oil|Coconut oil|Ghee|Butter|Cooking oil pouch|Cooking oil tin'),
  ...types('grocery', 'spices', 'spice_sachet', 'Turmeric powder|Whole turmeric|Cumin seeds|Ground cumin|Coriander seeds|Coriander powder|Chilli powder|Whole red chilli|Garam masala|Black pepper|Cardamom|Cloves|Cinnamon|Mustard seeds|Fennel seeds|Fenugreek seeds|Ajwain|Bay leaf|Whole spice mix|Salt|Rock salt|Chaat masala|Amchur|Hing'),
  ...types('grocery', 'snacks', 'snack_bag', 'Biscuits|Cookies|Potato chips|Banana chips|Namkeen|Bhujia|Mixture|Chivda|Popcorn|Roasted snacks|Chocolate|Chocolate bar|Candy|Indian sweets|Noodles|Instant noodles|Pasta|Vermicelli'),
  ...types('grocery', 'dairy', 'milk_carton', 'Milk|Curd|Yogurt|Paneer|Cheese|Butter|Buttermilk|Cream|Eggs'),
  ...types('grocery', 'pantry', 'carton', 'Sauce|Tomato ketchup|Pickle|Jam|Honey|Peanut butter|Sugar|Jaggery|Tea|Coffee|Green tea|Cocoa powder|Bottled water|Soft drink|Fruit juice|Packaged beverage|Dry fruits|Almonds|Cashews|Raisins|Peanuts|Pumpkin seeds|Sunflower seeds'),
  ...types('grocery', 'fresh-produce', 'fruit', 'Apple|Banana|Orange|Mango|Guava|Papaya|Pineapple|Grapes|Watermelon|Pomegranate|Lemon|Coconut'),
  ...types('grocery', 'vegetables', 'vegetable', 'Potato|Onion|Tomato|Cauliflower|Cabbage|Carrot|Cucumber|Brinjal|Okra|Spinach|Green chilli|Ginger|Garlic|Pumpkin|Bottle gourd|Beans|Peas|Capsicum|Coriander leaves|Lettuce'),
  ...types('grocery', 'frozen', 'carton', 'Frozen peas|Frozen corn|Frozen snacks|Frozen dessert|Ice cream'),
  ...types('stationery', 'writing', 'pen', 'Ballpoint pen|Gel pen|Fountain pen|Marker|Highlighter|Sketch pen|Pen refill|Whiteboard marker|Permanent marker|Brush pen'),
  ...types('stationery', 'drawing', 'pencil', 'Graphite pencil|Mechanical pencil|Colour pencil|Crayon|Charcoal pencil|Watercolour pencil'),
  ...types('stationery', 'paper-books', 'notebook', 'Exercise book|Spiral notebook|Long notebook|Diary|Drawing book|Graph book|Practical notebook|Register|A4 paper|Chart paper|Sticky notes|Flash cards|Writing pad'),
  ...types('stationery', 'tools', 'geometry_box', 'Eraser|Sharpener|Ruler|Compass|Protractor|Geometry box|Calculator|Stapler|Paper clips|Scissors|Glue stick|Adhesive tape|Clipboard|File folder|Pencil box|Pencil case|School bag|Paint brush|Watercolour set|Acrylic paint|Art paper|Craft supplies'),
  ...types('personal-care', 'bath-body', 'soap_bar', 'Soap bar|Shampoo|Conditioner|Face wash|Moisturizer|Body lotion|Deodorant|Perfume|Hair oil|Comb|Toothpaste|Toothbrush|Mouthwash|Hand wash|Sanitary care|Shaving products'),
  ...types('household', 'cleaning', 'cleaning_bottle', 'Laundry detergent|Detergent powder|Dishwashing liquid|Floor cleaner|Toilet cleaner|Glass cleaner|Cleaning brush|Sponge|Garbage bags|Tissue paper|Kitchen roll|Disinfectant'),
  ...types('household', 'home-kitchen', 'carton', 'Storage container|Bucket|Mug|Kitchen utensil|Plate|Bowl|Water bottle|Lunch box|Food storage jar|Kitchen towel|Broom|Mop'),
  ...types('electronics', 'accessories', 'electronics_accessory', 'Phone charger|USB cable|Earphones|Headphones|Mobile cover|Power bank|Memory card|Phone stand|Adapter|Computer mouse|Keyboard|Screen protector|Battery|LED bulb|Extension board'),
  ...types('general', 'hardware-garden-pets', 'generic_pack', 'Screw set|Wall hook|Tape measure|Plant pot|Gardening gloves|Seeds|Pet food|Pet toy|Toy car|Board game|Gift wrap|Fashion accessory|Sports bottle|Resistance band'),
  ...types('food', 'hot-drinks', 'coffee_cup', 'Cappuccino|Espresso|Latte|Americano|Hot coffee|Tea|Masala tea|Hot chocolate'),
  ...types('food', 'cold-drinks', 'drinking_glass', 'Cold coffee|Iced latte|Lemonade|Milkshake|Fresh juice|Cold drink|Smoothie'),
  ...types('food', 'quick-meals', 'food_tray', 'Sandwich|Momos|Biryani|Burger|Fries|Pizza slice|Roll|Noodles|Pasta|Indian thali|Rice meal|Dal meal|Paneer meal|Chicken meal|Salad|Soup'),
  ...types('food', 'bakery', 'pastry', 'Pastry|Croissant|Muffin|Doughnut|Cookie|Bread roll|Puff|Brownie'),
  ...types('food', 'cakes', 'cake', 'Sponge cake|Chocolate cake|Fruit cake|Cheesecake|Cupcake|Celebration cake'),
  ...types('grocery', 'breakfast', 'carton', 'Muesli|Granola|Cornmeal|Pancake mix|Dosa batter|Idli batter|Bread crumbs|Breakfast bar|Protein cereal|Instant porridge|Puffed rice|Makhana'),
  ...types('grocery', 'cooking-baking', 'carton', 'Baking powder|Baking soda|Yeast|Vinegar|Coconut milk|Coconut cream|Corn starch|Custard powder|Food colour|Vanilla extract|Baking chocolate|Cake mix|Breadcrumb mix|Panko crumbs|Soup mix|Stock cube|Ready gravy|Curry paste|Papad|Fryums|Vermicelli mix'),
  ...types('grocery', 'beverages', 'bottle', 'Sparkling water|Tonic water|Energy drink|Sports drink|Soda water|Malt drink|Flavoured milk|Lassi|Kombucha|Coconut water|Iced tea|Syrup concentrate|Drink powder|Coffee beans|Ground coffee|Instant coffee|Coffee capsule|Tea bags|Loose leaf tea|Decaffeinated tea'),
  ...types('grocery', 'chilled-prepared', 'carton', 'Tofu|Fresh cream|Whipping cream|Flavoured yogurt|Greek yogurt|Probiotic drink|Fresh pasta|Hummus|Fresh dip|Ready salad|Fresh dough|Fresh soup|Frozen vegetables mix|Frozen berries|Frozen fish|Frozen chicken|Frozen paratha|Frozen dumpling|Frozen pizza|Frozen fries'),
  ...types('grocery', 'specialty-food', 'jar', 'Gluten-free flour|Vegan spread|Sugar-free sweetener|Organic grain|Organic pulse|Low-sodium salt|Chia seed|Flax seed|Sesame seed|Sunflower seed|Trail mix|Dried cranberry|Dried apricot|Pistachio|Walnut|Dates|Prunes|Moringa powder|Protein powder|Meal replacement powder'),
  ...types('stationery', 'office-paper', 'notebook', 'Copy paper|Printer paper|Label sheet|Envelope|Index card|Carbon paper|Tracing paper|Watercolour paper|Kraft paper|Tissue sheet|Receipt roll|Ledger book|Meeting notebook|Planner|Calendar|Address book|Pocket notebook|Legal pad|Ruled pad|Squared paper'),
  ...types('stationery', 'office-tools', 'generic_pack', 'Hole punch|Binder clip|Bulldog clip|Push pin|Thumb tack|Rubber band|Correction fluid|Correction tape|Ink cartridge|Toner cartridge|Printer label|Paper shredder|Desk organizer|Book end|Stamp pad|Date stamp|Laminating pouch|Lamination sheet|Paper cutter|Utility knife'),
  ...types('stationery', 'school-art', 'generic_pack', 'Oil pastel|Soft pastel|Poster colour|Gouache paint|Canvas board|Palette|Easel|Modelling clay|Craft foam|Glitter glue|Origami paper|Paper mache|Bead kit|Embroidery thread|Sewing kit|Craft punch|Stencil|Safety scissors|Apron|School label'),
  ...types('stationery', 'learning-tech', 'electronics_accessory', 'Scientific calculator|Basic calculator|USB drive|Headset microphone|Presentation remote|Digital pen|Drawing tablet|Webcam cover|Book light|Reading magnifier|Educational globe|Abacus|Flash card set|Learning puzzle|Science kit|Circuit kit|Robotics kit|Microscope accessory'),
  ...types('personal-care', 'skin-care', 'bottle', 'Sunscreen|Lip balm|Face serum|Toner|Night cream|Eye cream|Face mask|Body scrub|Hand cream|Foot cream|Cleansing balm|Makeup remover|Aloe gel|After-sun lotion|Baby lotion|Body butter|Face mist|Primer|Foundation|Concealer|Compact powder|Blush|Lipstick|Nail polish'),
  ...types('personal-care', 'hair-care', 'bottle', 'Hair mask|Hair serum|Hair gel|Hair spray|Hair colour|Hair conditioner bar|Dry shampoo|Anti-dandruff shampoo|Hair brush|Hair clip|Hair band|Hair dryer|Straightener|Curling iron|Beard oil|Beard balm|Razor|Razor blade|Shaving foam|Aftershave'),
  ...types('personal-care', 'oral-care', 'generic_pack', 'Interdental brush|Dental floss|Tongue cleaner|Denture cleaner|Electric toothbrush head|Tooth powder|Kids toothpaste|Whitening toothpaste|Sensitive toothpaste|Travel toothbrush|Dental rinse|Orthodontic wax'),
  ...types('household', 'laundry', 'carton', 'Liquid detergent|Fabric conditioner|Laundry bar|Stain remover|Bleach|Laundry sanitizer|Washing machine cleaner|Drying rack|Clothes pegs|Laundry basket|Ironing board cover|Lint roller|Shoe polish|Shoe brush'),
  ...types('household', 'paper-disposables', 'carton', 'Facial tissue|Napkin|Paper plate|Paper cup|Foil roll|Cling film|Parchment paper|Paper bag|Compostable bag|Cotton swab|Cotton pad|Wet wipe|Baby wipe|Kitchen sponge|Scrub pad|Toothpick|Skewer|Disposable gloves'),
  ...types('household', 'kitchen-tools', 'generic_pack', 'Frying pan|Saucepan|Pressure cooker|Kettle|Cooking spoon|Spatula|Ladle|Whisk|Peeler|Grater|Chopping board|Knife set|Measuring cup|Measuring spoon|Colander|Strainer|Tongs|Rolling pin|Can opener|Bottle opener|Thermos flask|Water jug|Lunch bag'),
  ...types('household', 'storage-organization', 'generic_pack', 'Drawer organizer|Shoe rack|Clothes hanger|Storage basket|Plastic tub|Vacuum bag|Travel pouch|Laundry hamper|Shelf liner|Food clip|Cable organizer|Medicine organizer|Jewellery box|Under-bed storage|Closet organizer'),
  ...types('electronics', 'mobile-power', 'electronics_accessory', 'Fast charger|Wireless charger|Car charger|Charging dock|USB-C cable|Lightning cable|Micro USB cable|HDMI cable|Audio cable|Multiport adapter|Travel adapter|Wall adapter|AA battery|AAA battery|Coin cell battery|Rechargeable cell|Battery charger|Surge protector|Smart plug|Cable clip'),
  ...types('electronics', 'audio-device', 'electronics_accessory', 'Bluetooth speaker|Wired earbud|Wireless earbud|Over-ear headphone|Gaming headset|Microphone|Audio splitter|Bluetooth receiver|Portable radio|Soundbar accessory|Earbud case|Headphone stand'),
  ...types('electronics', 'computer-device', 'electronics_accessory', 'Laptop sleeve|Laptop stand|Mouse pad|USB hub|Webcam|Monitor cable|Display adapter|Laptop charger|Cooling pad|Keyboard cover|Stylus|Card reader|External SSD|Network cable|Wi-Fi adapter|Controller|Gamepad|Laptop cleaning kit'),
  ...types('electronics', 'lighting-electrical', 'electronics_accessory', 'LED tube light|Night lamp|Desk lamp|Emergency light|Torch|Rechargeable torch|Lamp holder|Electrical wire|Switch|Socket|Plug top|Fuse|Doorbell|Extension cable|Cable tie|Electrical tape|Voltage tester'),
  ...types('general', 'hardware', 'generic_pack', 'Nail assortment|Wood screw|Drywall screw|Wall plug|Nut and bolt|Washer|Hinge|Door stopper|Padlock|L-bracket|Sandpaper|Paint brush hardware|Paint roller|Masking tape|Sealant|Adhesive|Measuring tape|Hex key set|Screwdriver|Pliers|Wrench|Hammer|Safety goggles'),
  ...types('general', 'garden-outdoor', 'generic_pack', 'Watering can|Garden hose|Spray nozzle|Plant food|Potting soil|Compost|Garden fork|Hand trowel|Pruning shears|Plant tie|Seedling tray|Plant saucer|Bird feeder|Mosquito net|Outdoor lantern|Rain poncho|Umbrella|Reusable ice pack'),
  ...types('general', 'toys-games', 'generic_pack', 'Building blocks|Soft toy|Doll|Toy figure|Puzzle|Jigsaw puzzle|Playing cards|Chess set|Carrom accessories|Board game|Toy train|Toy construction vehicle|Remote control toy|Kite|Skipping rope|Yo-yo|Bubble solution|Play dough|Toy musical instrument|Kids craft kit'),
  ...types('food', 'breakfast-snack', 'plate_meal', 'Pancake|Waffle|French toast|Omelette|Egg roll|Porridge bowl|Fruit bowl|Yogurt parfait|Toast|Bagel|Granola bowl|Breakfast sandwich|Samosa|Kachori|Pakora|Cutlet|Spring roll|Dhokla|Kathi roll'),
  ...types('food', 'regional-meals', 'plate_meal', 'Khichuri|Luchi and aloo dum|Macher jhol meal|Chicken curry meal|Egg curry meal|Rajma chawal|Chole bhature|Pulao|Fried rice|Thukpa|Momos platter|Paratha meal|Roti meal|Fish fry|Chicken biryani|Veg biryani|Paneer curry meal|Dal tadka meal|South Indian meal|Bengali thali'),
  ...types('food', 'quick-bites', 'food_tray', 'Chicken momo|Veg momo|Tandoori momo|Steamed momo|French fries|Potato wedges|Chicken wrap|Veg wrap|Pav bhaji|Vada pav|Aloo tikki|Chow mein|Hakka noodles|Chilli chicken|Chicken popcorn|Fish finger|Garlic bread|Nachos|Taco|Hot dog|Grilled cheese'),
  ...types('food', 'desserts', 'pastry', 'Ice cream scoop|Kulfi|Rasgulla|Sandesh|Gulab jamun|Jalebi|Rasmalai|Mishti doi|Pudding|Fruit custard|Brownie sundae|Waffle dessert|Tiramisu|Mousse cup|Panna cotta|Macaron|Cheesecake slice|Tart|Popsicle|Sweet bun'),
  ...types('food', 'bakery-breads', 'bread', 'Sourdough loaf|Whole wheat loaf|Milk bread|Baguette|Garlic bread loaf|Dinner roll|Pita bread|Flatbread|Naan|Focaccia|Brioche|Banana bread|Tea cake|Rusk|Breadsticks|Pretzel|Bagel|Multigrain bread'),
];

export const PRODUCT_TAXONOMY_BY_ID = new Map(PRODUCT_TAXONOMY.map(item => [item.id, item]));
export const PRODUCT_TAXONOMY_TYPE_COUNT = PRODUCT_TAXONOMY.length;

export function taxonomyTypeFor(product: { productType?: string; categoryId?: string; subcategoryId?: string; category?: string; name?: string }) {
  const explicit = PRODUCT_TAXONOMY.find(item => item.id === product.productType || item.label.toLowerCase() === product.productType?.toLowerCase());
  if (explicit) return explicit;
  const text = `${product.categoryId || ''} ${product.subcategoryId || ''} ${product.category || ''} ${product.name || ''}`.toLowerCase();
  return PRODUCT_TAXONOMY.find(item => text.includes(item.label.toLowerCase())) || null;
}
