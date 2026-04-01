# usawa client

A web-based client for viewing and verifying content-addressed usawa ledgers.

## Features

- **Content-Addressed Loading**: Automatically discovers and loads entries from content-addressed storage
- **Directory Scanning**: Finds chain tip by scanning for highest serial number
- **Backwards Chain Traversal**: Builds complete ledger from individual entry files
- **Cryptographic Verification**: Full chain verification using libsodium
- **Real-time Display**: Transactions, balance sheet, and income/expense views

## Quick Start

### Content-Addressed Mode (Default)

1. Generate ledger with CLI export:

   ```bash
   cd /path/to/usawa
   python runnable/export.py --output-dir ledger_exports/ledger_gen_out.xml your-ledger.xml
   ```

2. Place exported content in client directory:

   ```
   usawa-client/
   └── ledger_exports/
       └── ledger_gen_out.xml/
           ├── <entry-hash-1>
           ├── <entry-hash-2>
           ├── <entry-hash-3>
           └── ledger_gen.xml
   ```

3. Serve the client directory:

   ```bash
   cd usawa-client
   python3 -m http.server 8080
   ```

4. Open http://localhost:8080

The client will automatically:

- Scan `ledger_exports/ledger_gen_out.xml/` for entry files
- Find the entry with highest serial number as chain tip
- Traverse backwards using parent references to build complete chain
- Display the reconstructed ledger

## Configuration

All content (entries and attachments) is served from the same content-addressed storage location via HTTP.

Edit `config.js`:

```javascript
const RESOLVER_PATH = "ledger_exports/ledger_gen_out.xml/";  // Content-addressed storage path for entries AND attachments
const LEDGER_FILE = "current.xml";  // Well-known ledger file that defines the tip
```

The `RESOLVER_PATH` serves both ledger entries and attachment files using their SHA512 hashes as filenames.

## Tip Resolution

The client resolves the chain tip in this priority order:

1. **Query String Override**: `?tip=<entry-hash>`
   ```
   http://localhost:8080/?tip=b276dcf433c93003206b4eaef9e74758021f00466b14a5ee353469531417ceb6d05d882872a7d47143aee82b1f480939d6bda03f9ef76f99dd315cc44bc67ef2
   ```

2. **Ledger File**: Fetches `current.xml` from `RESOLVER_PATH` and extracts tip from `<incoming><digest>` 

If both fail, an error is thrown.

## How It Works

1. **Directory Scan**: Lists files in `RESOLVER_PATH` via HTTP directory listing
2. **Serial Detection**: Fetches each 128-character filename (SHA512 hash) and parses `<serial>`
3. **Tip Discovery**: Entry with highest serial becomes the chain tip
4. **Chain Traversal**: Follows `<parent>` references backwards to genesis (`00000...`)
5. **Ledger Construction**: Rebuilds complete ledger with all entries in forward order

## File Structure

```
usawa-client/
├── index.html              # Main application
├── config.js               # Configuration
├── content-addressed.js    # Content-addressed loading logic
├── app.js                 # Application shell
├── verify.js              # Cryptographic verification
├── transactions.js        # Transaction display
├── balances.js           # Balance sheet
├── aggregate.js          # Data aggregation
├── schema.js             # XML validation
├── style.css             # Styling
└── ledger_exports/       # Content-addressed storage
    └── ledger_gen_out.xml/
        ├── <entry-hashes>  # Individual entry files
        └── ledger_gen.xml  # State file (unused in this mode)
```

## Browser Requirements

- Modern browser with ES6 support
- HTTP server (required for directory listing and CORS)

## Export Format

Uses usawa export format where:

- Each entry exported as individual file named by SHA512 hash
- Entries contain parent references creating a hash-linked chain
- No central ledger file needed - chain reconstructed from individual entries
