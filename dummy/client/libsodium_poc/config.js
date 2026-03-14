// Config

// Data source mode: "local" or "remote"
const DATA_MODE = "local"; // Change to "remote" for remote mode

// Genesis ledger (zero state) and full export filenames.
const ZERO_FILE = "assets/start.xml";
const FULL_FILE = "assets/full2.xml";

// Remote base URL (used in remote mode)
const BASE_URL = "http://localhost:9090"; // Example, set as needed

// Local-only: explicit list of state snapshot files.
// Leave empty when loading remotely — snapshots are fetched by digest hash.
const STATE_FILES = [];
