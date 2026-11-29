/* Grocery ERP - plain-language labels and Hindi translation.
   SIMPLE turns technical words into everyday English (always on).
   HI translates the everyday English into Hindi when the user picks हिंदी.
   Text on screen is translated as it appears, so pages need no changes to support a language. */
(function () {
  const SIMPLE = {
    // navigation & page names
    'Billing (POS)': 'New Bill', 'Sales & Returns': 'Bills & Returns', 'Cash register': 'Cash Box', 'Dashboard': 'Home',
    'Products': 'Items', 'Stock & batches': 'Stock', 'Purchases': 'Buy Stock', 'Users': 'Staff', 'Activity log': 'History',
    'Cash register (day open / close)': 'Cash Box', 'Godowns': 'Godowns',
    // login
    'Shop staff': 'Shop login', 'Platform admin': 'App owner', 'Shop code': 'Shop name or code', 'Sign in': 'Log in', 'Sign out': 'Log out',
    'Welcome back': 'Welcome', 'Sign in to your store account': 'Log in to your shop', 'Manage all shops on this platform': 'Manage all shops',
    'Signing in…': 'Logging in…', 'Signed in': 'Logged in as',
    // billing
    'Current bill': 'This bill', 'Custom item': 'Loose / other item', 'Held bills': 'Bills kept aside', 'Hold': 'Keep aside', 'Bill held': 'Bill kept aside',
    'Customer (F4)': 'Customer', 'Walk-in customer': 'Walk-in customer (no name)', 'Split': 'Mixed', 'Cash received ₹': 'Cash given by customer ₹',
    'Paid now ₹': 'Paid now ₹', 'Goes on udhaar': 'Goes in udhaar', 'Redeem points': 'Use reward points', 'Exact': 'Exact amount',
    'Search items or scan barcode / SKU  ·  F2': 'Type item name or scan barcode', 'Cart is empty': 'No items in the bill yet',
    'Scan a barcode or tap an item to start': 'Tap an item or scan a barcode to start', 'Return change': 'Give back',
    'Add as custom item': 'Add as loose item', 'Create product': 'Add as new item', 'Item not found': 'Item not found',
    'Item name *': 'Item name *', 'Price per unit (incl. GST) *': 'Price (with GST) *', 'Quantity *': 'Quantity *', 'Add to bill': 'Add to bill',
    'Sale complete · ': 'Bill saved · ', 'Print invoice': 'Print bill', 'Send on WhatsApp': 'Send on WhatsApp', 'Resume': 'Open',
    'No held bills.': 'No bills kept aside.', 'Multiple matches - tap the item': 'Many items match - tap the right one',
    // bills & returns
    'Invoices': 'Bills', 'Returns (credit notes)': 'Returns', 'Invoice': 'Bill', 'Return items': 'Return items', 'Cancel invoice': 'Cancel bill',
    'Invoice no / customer / phone': 'Bill no., customer name or phone', 'Refund as': 'Give money back by', 'Goods': 'Returned items',
    'Put back in stock': 'Put back in stock', 'Damaged - do not restock': 'Damaged - throw away', 'Credit note': 'Return receipt',
    'Return qty': 'How many returned', 'Already returned': 'Returned before', 'Sold': 'Sold', 'Refund': 'Money back', 'Restocked': 'Back in stock',
    'Invoice cancelled': 'Bill cancelled', 'All dates': 'All dates', 'Filter': 'Show',
    // items
    'SKU': 'Item code', 'SKU (auto if empty)': 'Item code (optional)', 'HSN code': 'HSN code (for GST)', 'Reorder level': 'Low stock alert at',
    'Cost price': 'Buying price', 'Cost': 'Buying price', 'Selling price (incl. GST) *': 'Selling price (with GST) *', 'Price': 'Selling price',
    'Margin': 'Profit %', 'Opening stock': 'Stock you have now', 'Expiry (opening batch)': 'Expiry date (optional)', 'Opening batch no': 'Batch no. (optional)',
    'Opening stock godown': 'Keep in godown', 'Nearest expiry': 'Nearest expiry', '+ Add product': '+ Add item', 'Add product': 'Add item',
    'New product': 'New item', 'Edit product': 'Edit item', 'Product saved': 'Item saved', 'Delete product': 'Delete item', 'Product': 'Item',
    'Import CSV': 'Upload from Excel (CSV)', 'Export CSV': 'Download for Excel', 'Print labels': 'Print price stickers',
    'Print barcode labels': 'Print price stickers', 'Batches & history': 'Stock details', 'Low stock only': 'Only low stock',
    'Search name / SKU / barcode / category / brand': 'Search item name, code or barcode', 'All categories': 'All types', 'Category': 'Type',
    'Import products from CSV': 'Upload items from Excel', 'Copies of each label': 'Stickers for each item',
    'Tick the products you want labels for': 'Tick the items you want stickers for',
    // stock
    'By godown': 'Stock list', 'Batches & expiry': 'Expiry & batches', 'Movements': 'Stock history', 'Stock take': 'Count stock',
    'Stock adjustment': 'Fix stock', 'Adjust stock': 'Fix stock', 'Adjust': 'Fix', 'Change (+ add / − remove)': 'Add or remove (put − to remove)',
    'Save count': 'Save count', 'System stock': 'In the app', 'Counted': 'You counted', 'Difference': 'Difference', 'Stock updated': 'Stock updated',
    'Transfer stock': 'Move stock', 'Transfers': 'Move stock', '+ New transfer': '+ Move stock', 'Transfer': 'Move',
    'Transfer stock between godowns': 'Move stock to another godown', 'From godown': 'From', 'To godown': 'To', 'Challan': 'Print slip',
    'Auto — earliest expiry first / new batch': 'Automatic (oldest expiry first)', 'Batch': 'Batch no.',
    // buy stock
    'Purchase bills': 'Stock arrived', '+ New purchase': '+ Stock arrived', 'New purchase': 'Stock arrived from supplier',
    'Purchase orders': 'Orders to suppliers', 'Returns to supplier': 'Return to supplier', '+ Return goods to supplier': '+ Return to supplier',
    'Return goods to supplier': 'Return to supplier', 'Supplier bill no': "Supplier's bill no.", 'Amount paid now': 'Paid now',
    'Paid by': 'Paid by', 'Unit cost': 'Buying price', 'New sell price': 'New selling price', 'New MRP': 'New MRP', 'Receive into godown': 'Keep in godown',
    'Settlement': 'How will they pay back?', 'Debit note': 'Return slip', 'Save purchase': 'Save', 'Purchase recorded, stock updated': 'Saved. Stock added.',
    '+ New purchase order': '+ Order to supplier', 'New purchase order': 'Order to supplier', 'PO from low-stock items': 'Order items that are running low',
    'Create PO': 'Order from supplier', '+ Add line': '+ Add another item', 'Type product name / SKU': 'Type item name',
    // people
    'Ledger': 'Khata', 'Bill history': 'Old bills', 'Receive payment': 'Take payment', 'Pay supplier': 'Pay supplier', 'WhatsApp reminder': 'WhatsApp reminder',
    'Credit limit': 'Max udhaar', 'Credit limit ₹ (0 = no limit)': 'Max udhaar allowed ₹ (0 = no limit)', 'Points': 'Reward points',
    'Opening balance (they owe you)': 'Old udhaar they owe you', 'Opening balance (you owe them)': 'Old amount you owe them',
    'Owes you': 'Udhaar (they owe)', 'You owe': 'You owe', 'With dues only': 'Only with udhaar', 'Edit details': 'Edit',
    'Debit (udhaar)': 'Udhaar given', 'Credit (received)': 'Money received', 'Bill / payable': 'Bill amount', 'Paid / returned': 'Paid',
    'Search name / phone': 'Search name or phone',
    // cash box
    'Open register': 'Start the day', 'Close register': 'Close the day', 'Opening cash ₹': 'Cash in box at start ₹', 'Counted cash ₹': 'Cash in box now ₹',
    'Expected': 'Should be', 'Register opened': 'Day started', 'Opening': 'Start cash', 'Counted': 'You counted',
    // money
    'Daily sales': 'Sales by day', 'Sales by product': 'Sales by item', 'Sales by category': 'Sales by type', 'Sales by cashier': 'Sales by staff',
    'Payment modes': 'Cash / UPI / Card totals', 'Sales returns': 'Returns', 'Day book (cash/bank in-out)': 'Money in & out',
    'Expenses by category': 'Expenses by type', 'Purchase register': 'All stock bought', 'Customer dues': 'Udhaar to collect',
    'Supplier dues': 'Money I owe suppliers', 'GST summary (by rate)': 'GST summary', 'HSN-wise summary': 'GST by HSN code',
    'Stock valuation': 'Value of my stock', 'Stock by godown': 'Stock in each godown', 'Batch-wise stock': 'Stock by batch',
    'Expiry list (batch-wise)': 'Expiry list', 'Stock transfers': 'Stock moved', 'Dead stock (not sold in period)': 'Items not selling',
    'Run': 'Show', 'Quick range…': 'Pick dates…', 'This financial year': 'This year (Apr-Mar)', 'Particulars': 'Details',
    // staff & settings
    'Role': 'Access', 'Cashier': 'Cashier', 'Manager': 'Manager', 'Admin': 'Owner', '+ Add user': '+ Add staff', 'New user': 'New staff',
    'User created': 'Staff added', 'Username *': 'Username *', 'Password * (min 6)': 'Password * (at least 6 letters)',
    'Reset password (leave blank to keep)': 'New password (leave empty to keep old)', 'Full name': 'Full name',
    'Billing & loyalty': 'Bill settings', 'Round bill total to nearest ₹1': 'Round bill to nearest ₹1', 'Loyalty points': 'Reward points',
    'Earn 1 point for every ₹': '1 reward point for every ₹', 'Value of 1 point when redeemed ₹': 'Value of 1 point ₹',
    'Shop details (printed on invoices)': 'Shop details (printed on bills)', 'Invoice footer': 'Message at bottom of bill',
    'Change my password': 'Change my password', 'Keyboard shortcuts (Billing)': 'Keyboard shortcuts (computer)',
    'Settings & password': 'Settings & password', 'My account & password': 'My account & password',
    // platform owner
    'Shops': 'Shops', '+ Add shop': '+ Add shop', 'Download all shops': 'Save backup of all shops', 'Restore all': 'Bring back from backup',
    'Restore from backup': 'Bring back from backup', 'Download backup': 'Save backup', 'Pause': 'Stop access', 'Activate': 'Allow access',
    'Paused': 'Stopped', 'Access till (empty = no expiry)': 'Allow access till (empty = always)', 'Edit details / expiry': 'Edit / extend access',
    'Shop admin username *': "Shop owner's username *", 'Shop admin password *': "Shop owner's password *", 'Shop code * (used to sign in)': 'Shop code * (used to log in)',
  };

  const HI = {
    // navigation & sections
    'Sell': 'बिक्री', 'Items & stock': 'सामान और स्टॉक', 'People': 'लोग', 'Money': 'पैसा', 'Shop': 'दुकान', 'Inventory': 'सामान और स्टॉक',
    'Parties': 'लोग', 'Accounts': 'पैसा', 'Admin': 'मालिक', 'Platform': 'ऐप मालिक',
    'Home': 'होम', 'New Bill': 'नया बिल', 'Bills & Returns': 'बिल और वापसी', 'Cash Box': 'गल्ला', 'Items': 'सामान', 'Stock': 'स्टॉक',
    'Godowns': 'गोदाम', 'Buy Stock': 'सामान खरीदें', 'Customers': 'ग्राहक', 'Suppliers': 'सप्लायर', 'Expenses': 'खर्चे', 'Reports': 'रिपोर्ट',
    'Staff': 'स्टाफ', 'History': 'इतिहास', 'Settings': 'सेटिंग', 'Help': 'मदद', 'Shops': 'दुकानें', 'My account': 'मेरा खाता', 'More': 'और',
    'Billing': 'बिल', 'Sales': 'बिक्री', 'Products': 'सामान', 'Register': 'गल्ला', 'Activity': 'इतिहास', 'Account': 'खाता',
    // login
    'Shop login': 'दुकान लॉगिन', 'App owner': 'ऐप मालिक', 'Welcome': 'स्वागत है', 'Log in to your shop': 'अपनी दुकान में लॉगिन करें',
    'Manage all shops': 'सभी दुकानें संभालें', 'Shop name or code': 'दुकान का नाम या कोड', 'Username': 'यूज़रनेम', 'Password': 'पासवर्ड',
    'Email': 'ईमेल', 'Log in': 'लॉगिन', 'Logging in…': 'लॉगिन हो रहा है…', 'Log out': 'लॉगआउट', 'Logged in as': 'लॉगिन है',
    'Username is not case-sensitive. You can type the shop code or the shop name.': 'दुकान का नाम या कोड लिख सकते हैं। छोटे-बड़े अक्षर से फर्क नहीं पड़ता।',
    'Forgot password? Ask your shop owner or the platform admin to reset it.': 'पासवर्ड भूल गए? दुकान मालिक से नया पासवर्ड लें।',
    'Enter your shop code': 'दुकान का नाम या कोड लिखें', 'Wrong username or password': 'यूज़रनेम या पासवर्ड गलत है',
    'Waking up the server, this can take up to a minute…': 'सर्वर चालू हो रहा है, एक मिनट लग सकता है…',
    // common actions
    'Save': 'सेव करें', 'Cancel': 'रद्द करें', 'Close': 'बंद करें', 'Edit': 'बदलें', 'Delete': 'हटाएं', 'Print': 'प्रिंट', 'View': 'देखें',
    'Search': 'खोजें', 'Show': 'दिखाएं', 'Copy': 'कॉपी', 'Saved': 'सेव हो गया', 'Deleted': 'हट गया', 'Remove': 'हटाएं', 'Removed': 'हट गया',
    'Yes': 'हाँ', 'No': 'नहीं', 'All': 'सभी', 'Today': 'आज', 'Yesterday': 'कल', 'Last 7 days': 'पिछले 7 दिन', 'This month': 'इस महीने',
    'Last month': 'पिछला महीना', 'This year (Apr-Mar)': 'यह साल (अप्रैल-मार्च)', 'Pick dates…': 'तारीख चुनें…', 'All dates': 'सभी तारीखें',
    'Date': 'तारीख', 'Time': 'समय', 'Name': 'नाम', 'Name *': 'नाम *', 'Phone': 'फ़ोन', 'Address': 'पता', 'Note': 'नोट', 'Amount': 'रकम',
    'Total': 'कुल', 'Subtotal': 'जोड़', 'Discount': 'छूट', 'Status': 'स्थिति', 'Qty': 'मात्रा', 'Unit': 'इकाई', 'Items in bill': 'बिल में सामान',
    'Balance': 'बाकी', 'Due': 'बाकी', 'Paid': 'दिया', 'Value': 'कीमत', 'Mode': 'तरीका', 'Reason': 'कारण', 'Details': 'विवरण', 'Type': 'प्रकार',
    'All types': 'सभी प्रकार', 'Ref': 'नंबर', 'By': 'किसने', 'User': 'यूज़र', 'Action': 'काम', 'Detail': 'विवरण', 'From': 'से', 'To': 'तक',
    'completed': 'पूरा', 'cancelled': 'रद्द', 'open': 'खुला', 'received': 'आ गया', 'Active': 'चालू', 'Disabled': 'बंद', 'Default': 'मुख्य',
    // billing
    'This bill': 'यह बिल', 'Loose / other item': 'खुला / दूसरा सामान', 'Bills kept aside': 'रोके हुए बिल', 'Keep aside': 'रोकें',
    'Bill kept aside': 'बिल रोक दिया', 'Customer': 'ग्राहक', 'Walk-in customer (no name)': 'आम ग्राहक (बिना नाम)', 'Payment': 'भुगतान',
    'Cash': 'नकद', 'UPI': 'UPI', 'Card': 'कार्ड', 'Mixed': 'मिला-जुला', 'Udhaar': 'उधार', 'Discount (₹ or %)': 'छूट (₹ या %)',
    'Cash given by customer ₹': 'ग्राहक ने नकद दिए ₹', 'Paid now ₹': 'अभी दिए ₹', 'Goes in udhaar': 'उधार में जाएगा', 'Use reward points': 'रिवॉर्ड पॉइंट इस्तेमाल करें',
    'Exact amount': 'पूरे पैसे', 'Type item name or scan barcode': 'सामान का नाम लिखें या बारकोड स्कैन करें', 'No items in the bill yet': 'बिल में अभी कोई सामान नहीं',
    'Tap an item or scan a barcode to start': 'शुरू करने के लिए सामान दबाएं या बारकोड स्कैन करें', 'Give back': 'वापस दें', 'Short by': 'कम हैं',
    'Add as loose item': 'खुला सामान जोड़ें', 'Add as new item': 'नया सामान बनाएं', 'Item not found': 'सामान नहीं मिला', 'Item name *': 'सामान का नाम *',
    'Price (with GST) *': 'दाम (GST सहित) *', 'Quantity *': 'मात्रा *', 'Add to bill': 'बिल में जोड़ें', 'Bill saved · ': 'बिल सेव हुआ · ',
    'Print bill': 'बिल प्रिंट करें', 'Send on WhatsApp': 'WhatsApp पर भेजें', 'Open': 'खोलें', 'No bills kept aside.': 'कोई रोका हुआ बिल नहीं।',
    'Many items match - tap the right one': 'कई सामान मिले - सही वाला दबाएं', 'Prices include GST': 'दाम में GST शामिल है', 'Round off': 'राउंड ऑफ',
    'Items': 'सामान', 'Out': 'खत्म', 'Billing from: ': 'इस गोदाम से बिल: ', 'Bill total': 'बिल की रकम', 'New bill': 'नया बिल',
    'GST %': 'GST %', 'GST': 'GST', 'MRP': 'MRP', 'custom': 'खुला',
    // bills & returns
    'Bills': 'बिल', 'Returns': 'वापसी', 'Bill': 'बिल', 'Return items': 'सामान वापसी', 'Cancel bill': 'बिल रद्द करें', 'Customer returned items': 'ग्राहक ने सामान लौटाया',
    'Bill no., customer name or phone': 'बिल नंबर, ग्राहक का नाम या फ़ोन', 'Give money back by': 'पैसे कैसे लौटाएं', 'Returned items': 'लौटा सामान',
    'Put back in stock': 'वापस स्टॉक में रखें', 'Damaged - throw away': 'खराब - फेंक दें', 'Return receipt': 'वापसी रसीद', 'How many returned': 'कितने लौटाए',
    'Returned before': 'पहले लौटाए', 'Sold': 'बिका', 'Money back': 'वापस पैसे', 'Back in stock': 'स्टॉक में वापस', 'Bill cancelled': 'बिल रद्द हुआ',
    'Cashier': 'कैशियर',
    // items
    'Item code': 'सामान कोड', 'Item code (optional)': 'सामान कोड (ज़रूरी नहीं)', 'Barcode': 'बारकोड', 'Brand': 'ब्रांड', 'HSN code (for GST)': 'HSN कोड (GST के लिए)',
    'Low stock alert at': 'स्टॉक कम होने की चेतावनी', 'Buying price': 'खरीद दाम', 'Selling price (with GST) *': 'बिक्री दाम (GST सहित) *', 'Selling price': 'बिक्री दाम',
    'Profit %': 'मुनाफ़ा %', 'Stock you have now': 'अभी कितना स्टॉक है', 'Expiry date (optional)': 'एक्सपायरी तारीख (ज़रूरी नहीं)', 'Batch no. (optional)': 'बैच नंबर (ज़रूरी नहीं)',
    'Keep in godown': 'किस गोदाम में रखें', 'Nearest expiry': 'सबसे पास की एक्सपायरी', '+ Add item': '+ सामान जोड़ें', 'Add item': 'सामान जोड़ें', 'New item': 'नया सामान',
    'Edit item': 'सामान बदलें', 'Item saved': 'सामान सेव हुआ', 'Delete item': 'सामान हटाएं', 'Item': 'सामान', 'Upload from Excel (CSV)': 'Excel (CSV) से डालें',
    'Download for Excel': 'Excel के लिए डाउनलोड', 'Print price stickers': 'दाम के स्टिकर प्रिंट करें', 'Stock details': 'स्टॉक की जानकारी', 'Only low stock': 'सिर्फ़ कम स्टॉक',
    'Search item name, code or barcode': 'सामान का नाम, कोड या बारकोड खोजें', 'Expiry': 'एक्सपायरी', 'Upload items from Excel': 'Excel से सामान डालें',
    'Stickers for each item': 'हर सामान के स्टिकर', 'Tick the items you want stickers for': 'जिन सामान के स्टिकर चाहिए उन पर टिक करें',
    'Expiry date': 'एक्सपायरी तारीख',
    // stock
    'Stock list': 'स्टॉक सूची', 'Expiry & batches': 'एक्सपायरी और बैच', 'Stock history': 'स्टॉक का इतिहास', 'Count stock': 'स्टॉक गिनें', 'Fix stock': 'स्टॉक ठीक करें',
    'Fix': 'ठीक करें', 'Add or remove (put − to remove)': 'जोड़ें या घटाएं (घटाने के लिए − लगाएं)', 'Save count': 'गिनती सेव करें', 'In the app': 'ऐप में',
    'You counted': 'आपने गिना', 'Difference': 'फर्क', 'Stock updated': 'स्टॉक अपडेट हुआ', 'Move stock': 'स्टॉक भेजें', '+ Move stock': '+ स्टॉक भेजें',
    'Move': 'भेजें', 'Move stock to another godown': 'दूसरे गोदाम में स्टॉक भेजें', 'Print slip': 'पर्ची प्रिंट', 'Automatic (oldest expiry first)': 'अपने आप (पहले पुरानी एक्सपायरी)',
    'Batch no.': 'बैच नंबर', 'Godown': 'गोदाम', 'Expired': 'एक्सपायर', 'Any expiry': 'कोई भी एक्सपायरी', 'Expiring in 7 days': '7 दिन में एक्सपायर',
    'In 30 days': '30 दिन में', 'In 90 days': '90 दिन में', 'All godowns': 'सभी गोदाम', 'Search product': 'सामान खोजें', 'Search product / batch': 'सामान या बैच खोजें',
    // buy stock
    'Stock arrived': 'सामान आया', '+ Stock arrived': '+ सामान आया', 'Stock arrived from supplier': 'सप्लायर से सामान आया', 'Orders to suppliers': 'सप्लायर को ऑर्डर',
    'Return to supplier': 'सप्लायर को वापसी', '+ Return to supplier': '+ सप्लायर को वापसी', "Supplier's bill no.": 'सप्लायर का बिल नंबर', 'Paid now': 'अभी दिए',
    'Paid by': 'कैसे दिए', 'New selling price': 'नया बिक्री दाम', 'New MRP': 'नया MRP', 'How will they pay back?': 'पैसे कैसे वापस मिलेंगे?', 'Return slip': 'वापसी पर्ची',
    'Saved. Stock added.': 'सेव हुआ। स्टॉक जुड़ गया।', '+ Order to supplier': '+ सप्लायर को ऑर्डर', 'Order to supplier': 'सप्लायर को ऑर्डर',
    'Order items that are running low': 'कम हो रहे सामान का ऑर्डर', 'Order from supplier': 'सप्लायर से मंगाएं', '+ Add another item': '+ और सामान जोड़ें',
    'Type item name': 'सामान का नाम लिखें', 'Supplier': 'सप्लायर', 'Add a supplier first': 'पहले एक सप्लायर जोड़ें',
    // people
    'Khata': 'खाता', 'Old bills': 'पुराने बिल', 'Take payment': 'पैसे लें', 'Pay supplier': 'सप्लायर को पैसे दें', 'WhatsApp reminder': 'WhatsApp याद दिलाएं',
    'Max udhaar': 'अधिकतम उधार', 'Max udhaar allowed ₹ (0 = no limit)': 'ज़्यादा से ज़्यादा उधार ₹ (0 = कोई सीमा नहीं)', 'Reward points': 'रिवॉर्ड पॉइंट',
    'Old udhaar they owe you': 'पुराना उधार जो उन्हें देना है', 'Old amount you owe them': 'पुराना पैसा जो आपको देना है', 'Udhaar (they owe)': 'उधार (उन्हें देना है)',
    'You owe': 'आपको देना है', 'Only with udhaar': 'सिर्फ़ उधार वाले', 'Udhaar given': 'उधार दिया', 'Money received': 'पैसे मिले', 'Bill amount': 'बिल की रकम',
    'Search name or phone': 'नाम या फ़ोन खोजें', 'GSTIN': 'GSTIN', 'Payment recorded': 'भुगतान दर्ज हुआ', 'Customer added': 'ग्राहक जुड़ गया',
    'New customer': 'नया ग्राहक', '+ Add customer': '+ ग्राहक जोड़ें', '+ Add supplier': '+ सप्लायर जोड़ें', 'Edit customer': 'ग्राहक बदलें', 'New supplier': 'नया सप्लायर',
    // cash box
    'Start the day': 'दिन शुरू करें', 'Close the day': 'दिन बंद करें', 'Cash in box at start ₹': 'शुरू में गल्ले में नकद ₹', 'Cash in box now ₹': 'अभी गल्ले में नकद ₹',
    'Should be': 'होना चाहिए', 'Day started': 'दिन शुरू हुआ', 'Start cash': 'शुरुआती नकद',
    // money & reports
    'Sales by day': 'दिन के हिसाब से बिक्री', 'Sales by item': 'सामान के हिसाब से बिक्री', 'Sales by type': 'प्रकार के हिसाब से बिक्री', 'Sales by staff': 'स्टाफ के हिसाब से बिक्री',
    'Sales by hour': 'घंटे के हिसाब से बिक्री', 'Cash / UPI / Card totals': 'नकद / UPI / कार्ड का जोड़', 'Top customers': 'सबसे अच्छे ग्राहक', 'Profit & Loss': 'मुनाफ़ा-नुकसान',
    'Money in & out': 'पैसा आया-गया', 'Expenses by type': 'प्रकार के हिसाब से खर्चे', 'All stock bought': 'सारी खरीदारी', 'Udhaar to collect': 'वसूलने वाला उधार',
    'Money I owe suppliers': 'सप्लायर को देने वाला पैसा', 'GST summary': 'GST सारांश', 'GST by HSN code': 'HSN कोड के हिसाब से GST', 'Value of my stock': 'मेरे स्टॉक की कीमत',
    'Stock in each godown': 'हर गोदाम का स्टॉक', 'Stock by batch': 'बैच के हिसाब से स्टॉक', 'Expiry list': 'एक्सपायरी सूची', 'Stock moved': 'भेजा गया स्टॉक',
    'Low stock': 'कम स्टॉक', 'Items not selling': 'न बिकने वाला सामान', 'Download (Excel)': 'डाउनलोड (Excel)', '+ Add expense': '+ खर्चा जोड़ें',
    'Add expense': 'खर्चा जोड़ें', 'Expense added': 'खर्चा जुड़ गया', 'Category *': 'प्रकार *', 'Amount ₹ *': 'रकम ₹ *', 'By category': 'प्रकार के हिसाब से',
    // home
    "Today's sales": 'आज की बिक्री', 'Net profit (month)': 'इस महीने का मुनाफ़ा', 'Udhaar to collect ': 'वसूलने वाला उधार', 'Stock value': 'स्टॉक की कीमत',
    'Sales · last 14 days': 'बिक्री · पिछले 14 दिन', "Today's collection": 'आज की वसूली', 'Top products': 'सबसे ज़्यादा बिकने वाले', 'Expiring soon': 'जल्दी एक्सपायर होने वाले',
    'Top udhaar': 'सबसे ज़्यादा उधार', 'Remind': 'याद दिलाएं', 'What do you want to do?': 'आप क्या करना चाहते हैं?',
    'Make a bill': 'बिल बनाएं', 'Stock arrived ': 'सामान आया', 'Collect udhaar': 'उधार वसूलें', 'Add a new item': 'नया सामान जोड़ें', 'Close the day ': 'दिन बंद करें',
    'All items are well stocked': 'सब सामान पूरा है', 'Nothing expiring soon': 'जल्दी कुछ एक्सपायर नहीं हो रहा', 'No pending udhaar': 'कोई उधार बाकी नहीं',
    'No sales yet today': 'आज अभी कोई बिक्री नहीं', 'No sales this month': 'इस महीने कोई बिक्री नहीं',
    // staff & settings
    'Access': 'अधिकार', 'Manager': 'मैनेजर', 'Owner': 'मालिक', '+ Add staff': '+ स्टाफ जोड़ें', 'New staff': 'नया स्टाफ', 'Staff added': 'स्टाफ जुड़ गया',
    'Username *': 'यूज़रनेम *', 'Password * (at least 6 letters)': 'पासवर्ड * (कम से कम 6 अक्षर)', 'New password (leave empty to keep old)': 'नया पासवर्ड (पुराना रखना हो तो खाली छोड़ें)',
    'Full name': 'पूरा नाम', 'Bill settings': 'बिल की सेटिंग', 'Round bill to nearest ₹1': 'बिल को पूरे ₹1 में करें', '1 reward point for every ₹': 'हर ₹ पर 1 रिवॉर्ड पॉइंट',
    'Value of 1 point ₹': '1 पॉइंट की कीमत ₹', 'Shop details (printed on bills)': 'दुकान की जानकारी (बिल पर छपेगी)', 'Message at bottom of bill': 'बिल के नीचे संदेश',
    'Shop name': 'दुकान का नाम', 'Change my password': 'मेरा पासवर्ड बदलें', 'Current password': 'मौजूदा पासवर्ड', 'New password (min 6)': 'नया पासवर्ड (कम से कम 6)',
    'Change': 'बदलें', 'Password changed': 'पासवर्ड बदल गया', 'Backup': 'बैकअप', 'Keyboard shortcuts (computer)': 'कीबोर्ड शॉर्टकट (कंप्यूटर)',
    'Settings & password': 'सेटिंग और पासवर्ड', 'My account & password': 'मेरा खाता और पासवर्ड', 'Dark mode': 'डार्क मोड', 'Light mode': 'लाइट मोड',
    'Language': 'भाषा', 'Extra features': 'अतिरिक्त सुविधाएं', 'On': 'चालू', 'Off': 'बंद', 'Edit user · ': 'स्टाफ बदलें · ',
    // platform owner
    '+ Add shop': '+ दुकान जोड़ें', 'Save backup of all shops': 'सभी दुकानों का बैकअप लें', 'Bring back from backup': 'बैकअप से वापस लाएं', 'Save backup': 'बैकअप लें',
    'Stop access': 'एक्सेस रोकें', 'Allow access': 'एक्सेस दें', 'Stopped': 'रुका हुआ', 'Allow access till (empty = always)': 'कब तक एक्सेस (खाली = हमेशा)',
    'Edit / extend access': 'बदलें / एक्सेस बढ़ाएं', "Shop owner's username *": 'दुकान मालिक का यूज़रनेम *', "Shop owner's password *": 'दुकान मालिक का पासवर्ड *',
    'Shop code * (used to log in)': 'दुकान कोड * (लॉगिन के लिए)', 'Add shop': 'दुकान जोड़ें', 'Shop created': 'दुकान बन गई', 'Owner name': 'मालिक का नाम',
    'Owner phone (WhatsApp)': 'मालिक का फ़ोन (WhatsApp)', 'City': 'शहर', 'Reset password': 'पासवर्ड बदलें', 'Delete shop': 'दुकान हटाएं',
    'Customer saves': 'ग्राहक की बचत',
    'points': 'पॉइंट',
    'The cash box is not started today.': 'आज गल्ला शुरू नहीं हुआ है।',
    'Start the day →': 'दिन शुरू करें →',
    'items running low': 'सामान कम हो रहे हैं',
    'More details (optional)': 'और जानकारी (ज़रूरी नहीं)',
    'e.g. Sugar 1kg': 'जैसे चीनी 1kg',
    '0 or 5%': '0 या 5%',
    'e.g. ravi': 'जैसे ravi',
    'e.g. sharma-kirana': 'जैसे sharma-kirana',
    'Order from supplier': 'सप्लायर से मंगाएं',
    'No customers yet.': 'अभी कोई ग्राहक नहीं।',
    'No suppliers yet.': 'अभी कोई सप्लायर नहीं।',
    'No products found.': 'कोई सामान नहीं मिला।',
    'No expenses in this period.': 'इन तारीखों में कोई खर्चा नहीं।',
    'No purchases yet.': 'अभी कोई खरीद नहीं।',
    'Nothing here yet.': 'यहाँ अभी कुछ नहीं।',
    'No invoices for this selection.': 'इन तारीखों में कोई बिल नहीं।',
    'No returns to suppliers yet.': 'सप्लायर को अभी कोई वापसी नहीं।',
    'Total udhaar to collect': 'कुल वसूलने वाला उधार',
    'Total you owe': 'कुल देना है',
    'Add customer': 'ग्राहक जोड़ें',
    'Add supplier': 'सप्लायर जोड़ें',
    'Add staff': 'स्टाफ जोड़ें',
    'Add godown': 'गोदाम जोड़ें',
    'Add user': 'स्टाफ जोड़ें',
    'Shop name *': 'दुकान का नाम *', 'Start with': 'शुरुआत', 'Empty shop': 'खाली दुकान', 'Sample products (demo)': 'नमूना सामान (डेमो)',
    'Add shops, stop or allow their access, and keep backups. Every shop has its own separate data.': 'दुकानें जोड़ें, उनका एक्सेस रोकें या दें, और बैकअप रखें। हर दुकान का डेटा अलग रहता है।',
    'Everything done here, with date and time.': 'यहाँ किया गया हर काम, तारीख और समय के साथ।',
    'Change your password.': 'अपना पासवर्ड बदलें।',
    "Today's sales, udhaar and stock - all in one place.": 'आज की बिक्री, उधार और स्टॉक - सब एक जगह।',
    'Tap items or scan barcodes, then save the bill.': 'सामान दबाएं या बारकोड स्कैन करें, फिर बिल सेव करें।',
    'See old bills, print them, or take back returned items.': 'पुराने बिल देखें, प्रिंट करें या लौटाया सामान वापस लें।',
    'Count the cash in the morning and again at night.': 'सुबह और रात को गल्ले का नकद गिनें।',
    'All the items you sell, with price and stock.': 'आप जो भी बेचते हैं, दाम और स्टॉक के साथ।',
    'How much of each item you have. Fix wrong counts here.': 'हर सामान कितना है। गलत गिनती यहाँ ठीक करें।',
    'Your shops and storerooms, and the stock in each.': 'आपकी दुकानें और गोदाम, और हर एक में स्टॉक।',
    'Add stock when it comes from your supplier.': 'सप्लायर से सामान आने पर यहाँ जोड़ें।',
    'Your customers, their udhaar and payments.': 'आपके ग्राहक, उनका उधार और भुगतान।',
    'The people you buy from and how much you owe them.': 'जिनसे आप सामान खरीदते हैं और उन्हें कितना देना है।',
    'Rent, salary, electricity and other shop costs.': 'किराया, सैलरी, बिजली और दुकान के दूसरे खर्चे।',
    'Sales, profit and GST - pick a report and dates.': 'बिक्री, मुनाफ़ा और GST - रिपोर्ट और तारीख चुनें।',
    'Add staff and decide what they can do.': 'स्टाफ जोड़ें और तय करें वे क्या कर सकते हैं।',
    'Who did what, and when.': 'किसने क्या किया और कब।',
    'Shop name, bill settings, language and password.': 'दुकान का नाम, बिल की सेटिंग, भाषा और पासवर्ड।',
    'Simple steps for everyday work.': 'रोज़ के काम के आसान तरीके।',
    'Good morning': 'सुप्रभात',
    'Good afternoon': 'नमस्ते',
    'Good evening': 'शुभ संध्या',
    'Sell to a customer': 'ग्राहक को बेचें',
    'Add new stock from supplier': 'सप्लायर से आया सामान जोड़ें',
    'Take payment from customer': 'ग्राहक से पैसे लें',
    'Add expense': 'खर्चा जोड़ें',
    'Rent, salary, bills…': 'किराया, सैलरी, बिल…',
    'Something new to sell': 'बेचने का नया सामान',
    'Count cash in the box': 'गल्ले का नकद गिनें',
    'This month': 'इस महीने',
    'Gross profit (month)': 'कुल मुनाफ़ा (महीना)',
    'Save bill': 'बिल सेव करें',
    'See bill': 'बिल देखें',
    'item': 'सामान',
    'items': 'सामान',
    'Go there →': 'यहाँ जाएं →',
    'Choose the language for this phone or computer.': 'इस फ़ोन या कंप्यूटर के लिए भाषा चुनें।',
    "Most shops don't need these. Turn on to use godowns, batch numbers, orders to suppliers and more reports.": 'ज़्यादातर दुकानों को इनकी ज़रूरत नहीं। गोदाम, बैच नंबर, सप्लायर को ऑर्डर और ज़्यादा रिपोर्ट के लिए चालू करें।',
    'Off (simple)': 'बंद (आसान)',
    'Cashier - only billing': 'कैशियर - सिर्फ़ बिल',
    'Manager - everything except staff': 'मैनेजर - स्टाफ छोड़कर सब',
    'Owner - everything': 'मालिक - सब कुछ',
    'Sales': 'बिक्री',
    'Accounts': 'पैसा',
    'Stock': 'स्टॉक',
  };

  let lang = 'en';
  try { lang = localStorage.getItem('lang') || ((navigator.language || '').toLowerCase().startsWith('hi') ? 'hi' : 'en'); } catch (e) {}

  const tr = s => {
    const k = s.trim();
    if (!k) return s;
    let v = SIMPLE[k] || k;
    if (lang === 'hi') v = HI[v] || v;
    return v === k ? s : s.replace(k, v);
  };
  const SKIP = {SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1};
  function fixText(n) {
    const p = n.parentNode;
    if (!p || SKIP[p.nodeName] || (p.closest && p.closest('.nt'))) return;
    const v = tr(n.data);
    if (v !== n.data) n.data = v;
  }
  function fixEl(el) {
    for (const a of ['placeholder', 'title', 'aria-label', 'label']) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return fixText(root);
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    fixEl(root);
    root.querySelectorAll('[placeholder],[title],[aria-label],optgroup[label]').forEach(fixEl);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) fixText(n);
  }
  const mo = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') fixEl(m.target);
      else m.addedNodes.forEach(walk);
    }
  });

  window.LANG = {
    get: () => lang,
    set(l) { try { localStorage.setItem('lang', l); } catch (e) {} location.reload(); },
    t: tr,
    start() {
      document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
      walk(document.body);
      mo.observe(document.body, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label', 'label']});
    },
  };
})();
window.LANG.start();
