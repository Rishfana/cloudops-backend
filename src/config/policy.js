import yaml from 'js-yaml';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Path to Policy.yml (Assuming it's in the project root, 3 levels up from src/config)
// c:\nextgen\cloudOpsCopy\server\src\config -> c:\nextgen\cloudOpsCopy\Policy.yml
// If server is at c:\nextgen\cloudOpsCopy\server, then 
// ../../../Policy.yml might target c:\nextgen\cloudOpsCopy\Policy.yml if running from src/config context physically
// But typically process.cwd() is server root.
// Let's rely on finding it relative to this file.
// src/config -> src -> server -> root (of server) -> cloudOpsCopy root
const POLICY_PATH = path.join(__dirname, '../../../Policy.yml');

let policyCache = null;

const loadPolicy = () => {
    try {
        if (!fs.existsSync(POLICY_PATH)) {
            console.warn(`Policy file not found at ${POLICY_PATH}. Using defaults.`);
            return {};
        }
        const fileContents = fs.readFileSync(POLICY_PATH, 'utf8');
        policyCache = yaml.load(fileContents);
        console.log('Policy loaded successfully');
        // console.log(policyCache, 222222222);

        return policyCache;
    } catch (e) {
        console.error('Failed to load policy:', e);
        return {};
    }
};

// Initial load
loadPolicy();

export const getPolicy = () => {
    // Optional: reload if needed, or just return cached
    if (!policyCache) {
        return loadPolicy();
    }
    return policyCache;
};

// Auto-reload on change (optional, but requested implicitly by "dynamic" nature)
fs.watchFile(POLICY_PATH, (curr, prev) => {
    console.log('Policy file changed. Reloading...');
    loadPolicy();
});

export default getPolicy;
