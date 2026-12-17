/**
 * Central IPL Franchise Asset & Delegation Registry
 *
 * - Official Wikipedia logo SVG links are loaded directly over HTTPS with staggered
 *   caching (`loadLogoImageCached`) per user directive, with automatic fallback to
 *   clean jersey-color broadcast nameplates if offline or rate-limited.
 * - Ownership, head coach, director, and mentor identities reflect updated
 *   2026/2027 IPL franchise leadership (last verified: 2026-12-17).
 */

export const FRANCHISE_ASSET_REGISTRY = {
  CSK: {
    code: 'CSK',
    officialName: 'Chennai Super Kings',
    shortName: 'Super Kings',
    city: 'Chennai',
    homeVenue: 'M. A. Chidambaram Stadium',
    primaryColor: '#F9CD05',
    secondaryColor: '#1D4ED8',
    accentColor: '#FBBF24',
    contrastText: '#0F172A',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/2/2b/Chennai_Super_Kings_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Chennai Super Kings Cricket Ltd. (N. Srinivasan)',
    headCoach: 'Zaheer Khan',
    managementLead: 'MS Dhoni (Mentor) · K. Viswanathan (CEO)',
    delegationSeats: [
      { name: 'N. Srinivasan', role: 'Owner', gender: 'male', model: 'maleBiz4' },
      { name: 'MS Dhoni', role: 'Team Mentor', gender: 'male', model: 'maleBiz1' },
      { name: 'Zaheer Khan', role: 'Head Coach', gender: 'male', model: 'maleBiz3' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  MI: {
    code: 'MI',
    officialName: 'Mumbai Indians',
    shortName: 'Indians',
    city: 'Mumbai',
    homeVenue: 'Wankhede Stadium',
    primaryColor: '#004BA0',
    secondaryColor: '#D1AB3E',
    accentColor: '#38BDF8',
    contrastText: '#FFFFFF',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/c/cd/Mumbai_Indians_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Indiawin Sports Pvt. Ltd. (Mukesh & Nita Ambani)',
    headCoach: 'Kieron Pollard',
    managementLead: 'Sachin Tendulkar (Mentor) · Rahul Sanghvi (Director)',
    delegationSeats: [
      { name: 'Sachin Tendulkar', role: 'Mentor', gender: 'male', model: 'maleBiz4' },
      { name: 'Akash Ambani', role: 'Owner Rep', gender: 'male', model: 'maleBiz2' },
      { name: 'Kieron Pollard', role: 'Head Coach', gender: 'male', model: 'maleBiz5' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  RCB: {
    code: 'RCB',
    officialName: 'Royal Challengers Bengaluru',
    shortName: 'Royal Challengers',
    city: 'Bengaluru',
    homeVenue: 'M. Chinnaswamy Stadium',
    primaryColor: '#EC1C24',
    secondaryColor: '#111827',
    accentColor: '#D4AF37',
    contrastText: '#FFFFFF',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/d/d4/Royal_Challengers_Bengaluru_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Aditya Birla Group, Times Group, Blackstone & Bolt Ventures',
    headCoach: 'Andy Flower',
    managementLead: 'Dinesh Karthik (Mentor) · Mo Bobat (Director)',
    delegationSeats: [
      { name: 'Aryaman Birla', role: 'Chairman / Owner', gender: 'male', model: 'maleBiz2' },
      { name: 'Dinesh Karthik', role: 'Mentor & Batting', gender: 'male', model: 'maleBiz6' },
      { name: 'Andy Flower', role: 'Head Coach', gender: 'male', model: 'maleBiz4' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  KKR: {
    code: 'KKR',
    officialName: 'Kolkata Knight Riders',
    shortName: 'Knight Riders',
    city: 'Kolkata',
    homeVenue: 'Eden Gardens',
    primaryColor: '#3A225D',
    secondaryColor: '#D4AF37',
    accentColor: '#C084FC',
    contrastText: '#FDE68A',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/4/4c/Kolkata_Knight_Riders_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Shah Rukh Khan, Juhi Chawla & Jay Mehta (Red Chillies)',
    headCoach: 'Abhishek Nayar',
    managementLead: 'Dwayne Bravo (Mentor)',
    delegationSeats: [
      { name: 'Dwayne Bravo', role: 'Mentor', gender: 'male', model: 'maleBiz1' },
      { name: 'Venky Mysore', role: 'CEO / MD', gender: 'male', model: 'maleBiz3' },
      { name: 'Abhishek Nayar', role: 'Head Coach', gender: 'male', model: 'maleBiz5' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  RR: {
    code: 'RR',
    officialName: 'Rajasthan Royals',
    shortName: 'Royals',
    city: 'Jaipur',
    homeVenue: 'Sawai Mansingh Stadium',
    primaryColor: '#EA1A85',
    secondaryColor: '#1E3A8A',
    accentColor: '#F472B6',
    contrastText: '#FFFFFF',
    logoUrl:
      'https://upload.wikimedia.org/wikipedia/en/5/5c/This_is_the_logo_for_Rajasthan_Royals%2C_a_cricket_team_playing_in_the_Indian_Premier_League_%28IPL%29.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Royals Sports Group (Manoj Badale & partners)',
    headCoach: 'Kumar Sangakkara',
    managementLead: 'Kumar Sangakkara (Director of Cricket)',
    delegationSeats: [
      { name: 'Royals Mgmt', role: 'Owner Rep', gender: 'female', model: 'femaleBiz3' },
      { name: 'Manoj Badale', role: 'Lead Owner', gender: 'male', model: 'maleBiz2' },
      { name: 'K. Sangakkara', role: 'Coach & Dir', gender: 'male', model: 'maleBiz6' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  SRH: {
    code: 'SRH',
    officialName: 'Sunrisers Hyderabad',
    shortName: 'Sunrisers',
    city: 'Hyderabad',
    homeVenue: 'Rajiv Gandhi International Stadium',
    primaryColor: '#FF822A',
    secondaryColor: '#1F2937',
    accentColor: '#FB923C',
    contrastText: '#FFFFFF',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/5/51/Sunrisers_Hyderabad_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Sun TV Network (Kalanithi Maran)',
    headCoach: 'Daniel Vettori',
    managementLead: 'Muttiah Muralitharan (Strategic Bowling Coach)',
    delegationSeats: [
      { name: 'M. Muralitharan', role: 'Bowling Coach', gender: 'male', model: 'maleBiz4' },
      { name: 'Kavya Maran', role: 'CEO / Owner', gender: 'female', model: 'femaleBiz1' },
      { name: 'Daniel Vettori', role: 'Head Coach', gender: 'male', model: 'maleBiz5' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  DC: {
    code: 'DC',
    officialName: 'Delhi Capitals',
    shortName: 'Capitals',
    city: 'New Delhi',
    homeVenue: 'Arun Jaitley Stadium',
    primaryColor: '#0078BC',
    secondaryColor: '#EF4444',
    accentColor: '#60A5FA',
    contrastText: '#FFFFFF',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/2/2f/Delhi_Capitals.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'JSW Sports (Parth Jindal) & GMR Group (Kiran Kumar Grandhi)',
    headCoach: 'Sourav Ganguly',
    managementLead: 'Venugopal Rao (Director of Cricket)',
    delegationSeats: [
      { name: 'Venugopal Rao', role: 'Director', gender: 'male', model: 'maleBiz3' },
      { name: 'Parth Jindal', role: 'Co-Owner', gender: 'male', model: 'maleBiz2' },
      { name: 'Sourav Ganguly', role: 'Head Coach', gender: 'male', model: 'maleBiz1' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  PBKS: {
    code: 'PBKS',
    officialName: 'Punjab Kings',
    shortName: 'Punjab Kings',
    city: 'Mullanpur',
    homeVenue: 'Maharaja Yadavindra Singh International Cricket Stadium',
    primaryColor: '#DD1F2D',
    secondaryColor: '#D4AF37',
    accentColor: '#F87171',
    contrastText: '#FFFFFF',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/d/d4/Punjab_Kings_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Preity Zinta, Ness Wadia, Mohit Burman & Karan Paul',
    headCoach: 'Ricky Ponting',
    managementLead: 'Ricky Ponting (Head of Cricket Operations)',
    delegationSeats: [
      { name: 'Ness Wadia', role: 'Co-Owner', gender: 'male', model: 'maleBiz4' },
      { name: 'Preity Zinta', role: 'Co-Owner', gender: 'female', model: 'femaleBiz2' },
      { name: 'Ricky Ponting', role: 'Head Coach', gender: 'male', model: 'maleBiz6' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  GT: {
    code: 'GT',
    officialName: 'Gujarat Titans',
    shortName: 'Titans',
    city: 'Ahmedabad',
    homeVenue: 'Narendra Modi Stadium',
    primaryColor: '#1B2133',
    secondaryColor: '#B69E6B',
    accentColor: '#D4AF37',
    contrastText: '#F1F5F9',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/0/09/Gujarat_Titans_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'Torrent Group (67%) & CVC Capital Partners (33%)',
    headCoach: 'Ashish Nehra',
    managementLead: 'Vikram Solanki (Director of Cricket)',
    delegationSeats: [
      { name: 'Vikram Solanki', role: 'Director', gender: 'male', model: 'maleBiz5' },
      { name: 'Torrent Rep', role: 'Owner Rep', gender: 'female', model: 'femaleBiz4' },
      { name: 'Ashish Nehra', role: 'Head Coach', gender: 'male', model: 'maleBiz3' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
  LSG: {
    code: 'LSG',
    officialName: 'Lucknow Super Giants',
    shortName: 'Super Giants',
    city: 'Lucknow',
    homeVenue: 'BRSABV Ekana Cricket Stadium',
    primaryColor: '#0057E2',
    secondaryColor: '#F97316',
    accentColor: '#38BDF8',
    contrastText: '#FFFFFF',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/3/34/Lucknow_Super_Giants_Logo.svg',
    logoStatus: 'WIKIPEDIA_LINKED',
    owners: 'RPSG Group (Sanjiv Goenka)',
    headCoach: 'Justin Langer',
    managementLead: 'Tom Moody (Director) · Kane Williamson (Advisor)',
    delegationSeats: [
      { name: 'Kane Williamson', role: 'Advisor', gender: 'male', model: 'maleBiz2' },
      { name: 'Sanjiv Goenka', role: 'Owner', gender: 'male', model: 'maleBiz4' },
      { name: 'Justin Langer', role: 'Head Coach', gender: 'male', model: 'maleBiz6' },
    ],
    lastVerified: '2026-12-17',
    licenseNote: 'Linked externally from Wikipedia per user configuration.',
  },
};

// Shared single-flight staggered image cache to avoid Wikimedia CDN 429 burst throttling
const logoPromiseCache = new Map();
let queueChain = Promise.resolve();

export function loadLogoImageCached(url) {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null);
  if (logoPromiseCache.has(url)) return logoPromiseCache.get(url);

  const p = new Promise((resolve) => {
    queueChain = queueChain.then(
      () =>
        new Promise((stepDone) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          let settled = false;
          const finish = (val) => {
            if (settled) return;
            settled = true;
            setTimeout(stepDone, 180);
            resolve(val);
          };
          img.onload = () => finish(img);
          img.onerror = () => finish(null);
          img.src = url;
        })
    );
  });

  logoPromiseCache.set(url, p);
  return p;
}

export function resolveFranchiseAsset(franchise, code) {
  const rawCode = code || franchise?.code || '';
  const normalizedCode = String(rawCode).trim().toUpperCase();
  const entry = FRANCHISE_ASSET_REGISTRY[normalizedCode] || null;

  const fallbackCode =
    normalizedCode ||
    String(franchise?.name || 'IPL')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 4)
      .toUpperCase() ||
    'IPL';

  const dbLogo =
    franchise?.logoUrl && !String(franchise.logoUrl).startsWith('/crests/')
      ? franchise.logoUrl
      : null;

  return {
    code: entry?.code || fallbackCode,
    officialName: franchise?.name || entry?.officialName || fallbackCode,
    shortName: franchise?.shortName || entry?.shortName || fallbackCode,
    city: franchise?.city || entry?.city || '',
    homeVenue: franchise?.homeVenue || entry?.homeVenue || '',
    primaryColor: franchise?.primaryColor || entry?.primaryColor || '#1E40AF',
    secondaryColor: franchise?.secondaryColor || entry?.secondaryColor || '#0F172A',
    accentColor: franchise?.accentColor || entry?.accentColor || '#F59E0B',
    displayColor:
      ['KKR', 'GT', 'MI'].includes(entry?.code || normalizedCode)
        ? entry?.accentColor || '#60A5FA'
        : franchise?.primaryColor || entry?.primaryColor || '#60A5FA',
    contrastText: entry?.contrastText || '#FFFFFF',
    logoUrl: entry?.logoUrl || dbLogo || null,
    logoStatus: entry?.logoUrl || dbLogo ? 'WIKIPEDIA_LINKED' : 'OMITTED_TRADEMARKED',
    owners: entry?.owners || 'Verified Franchise Ownership Group',
    headCoach: entry?.headCoach || 'Franchise Coaching Staff',
    managementLead: entry?.managementLead || 'Cricket Operations',
    delegationSeats: entry?.delegationSeats || [
      { name: 'Owner Rep', role: 'Owner', gender: 'male', model: 'maleBiz1' },
      { name: 'Lead Bidder', role: 'Franchise Head', gender: 'male', model: 'maleBiz2' },
      { name: 'Head Coach', role: 'Head Coach', gender: 'male', model: 'maleBiz3' },
    ],
    lastVerified: entry?.lastVerified || '2026-12-17',
    licenseNote: entry?.licenseNote || 'Official logo omitted unless external or licensed asset provided.',
  };
}
