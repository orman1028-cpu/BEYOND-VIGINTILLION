import { DEFAULT_EXECUTIVE_CONTACTS } from '../executiveInbox';
import { SECTORS } from '../data/industries';
import type { SectorId } from '../types';
import { BPE_NPC_REGISTRY } from './registry';
import { formatNpcId, getPortraitAssetRef } from './portraitManifest';
import type {
  NpcAgeRange,
  NpcCategoryId,
  NpcCommunicationStyle,
  NpcContactCategory,
  NpcGenderPresentation,
  NpcMasterProfile,
} from './socialTypes';

interface PortraitVisualHint {
  readonly category: NpcCategoryId;
  readonly gender: NpcGenderPresentation;
  readonly ageRange: NpcAgeRange;
  readonly regionHint: number;
}

/**
 * Hand-verified visual metadata matching each of the 112 cropped borderless
 * studio portraits so names, age ranges, and categories align coherently with
 * the rendered face (zero mismatched gender/age/role assignments).
 */
const VERIFIED_PORTRAIT_HINTS: Record<number, PortraitVisualHint> = {
  // Batch 1: Executives (NPC-0001..NPC-0016)
  1: { category: 'business_executives', gender: 'Woman', ageRange: '40–49', regionHint: 0 },
  2: { category: 'business_executives', gender: 'Man', ageRange: '60–74', regionHint: 1 },
  3: { category: 'business_executives', gender: 'Man', ageRange: '30–39', regionHint: 2 },
  4: { category: 'business_executives', gender: 'Woman', ageRange: '30–39', regionHint: 3 },
  5: { category: 'business_executives', gender: 'Man', ageRange: '60–74', regionHint: 4 },
  6: { category: 'business_executives', gender: 'Woman', ageRange: '22–29', regionHint: 5 },
  7: { category: 'business_executives', gender: 'Woman', ageRange: '50–59', regionHint: 6 },
  8: { category: 'business_executives', gender: 'Man', ageRange: '40–49', regionHint: 7 },
  9: { category: 'business_executives', gender: 'Man', ageRange: '50–59', regionHint: 3 },
  10: { category: 'business_executives', gender: 'Woman', ageRange: '30–39', regionHint: 4 },
  11: { category: 'business_executives', gender: 'Woman', ageRange: '60–74', regionHint: 1 },
  12: { category: 'business_executives', gender: 'Man', ageRange: '40–49', regionHint: 0 },
  13: { category: 'business_executives', gender: 'Man', ageRange: '22–29', regionHint: 2 },
  14: { category: 'business_executives', gender: 'Woman', ageRange: '40–49', regionHint: 7 },
  15: { category: 'business_executives', gender: 'Man', ageRange: '60–74', regionHint: 3 },
  16: { category: 'business_executives', gender: 'Woman', ageRange: '22–29', regionHint: 0 },

  // Batch 2: Employees & Workforce (NPC-0017..NPC-0032)
  17: { category: 'employees_workforce', gender: 'Woman', ageRange: '30–39', regionHint: 2 },
  18: { category: 'employees_workforce', gender: 'Man', ageRange: '40–49', regionHint: 0 },
  19: { category: 'employees_workforce', gender: 'Woman', ageRange: '50–59', regionHint: 3 },
  20: { category: 'employees_workforce', gender: 'Man', ageRange: '50–59', regionHint: 7 },
  21: { category: 'employees_workforce', gender: 'Woman', ageRange: '30–39', regionHint: 4 },
  22: { category: 'employees_workforce', gender: 'Man', ageRange: '30–39', regionHint: 5 },
  23: { category: 'employees_workforce', gender: 'Man', ageRange: '30–39', regionHint: 6 },
  24: { category: 'employees_workforce', gender: 'Woman', ageRange: '30–39', regionHint: 0 },
  25: { category: 'employees_workforce', gender: 'Woman', ageRange: '50–59', regionHint: 1 },
  26: { category: 'employees_workforce', gender: 'Woman', ageRange: '22–29', regionHint: 2 },
  27: { category: 'employees_workforce', gender: 'Man', ageRange: '30–39', regionHint: 3 },
  28: { category: 'employees_workforce', gender: 'Man', ageRange: '50–59', regionHint: 4 },
  29: { category: 'employees_workforce', gender: 'Man', ageRange: '30–39', regionHint: 1 },
  30: { category: 'employees_workforce', gender: 'Woman', ageRange: '50–59', regionHint: 0 },
  31: { category: 'employees_workforce', gender: 'Man', ageRange: '50–59', regionHint: 5 },
  32: { category: 'employees_workforce', gender: 'Woman', ageRange: '22–29', regionHint: 5 },

  // Batch 3: Investors & Financial Professionals (NPC-0033..NPC-0048)
  33: { category: 'investors_finance', gender: 'Man', ageRange: '40–49', regionHint: 6 },
  34: { category: 'investors_finance', gender: 'Woman', ageRange: '30–39', regionHint: 0 },
  35: { category: 'investors_finance', gender: 'Man', ageRange: '60–74', regionHint: 1 },
  36: { category: 'investors_finance', gender: 'Woman', ageRange: '30–39', regionHint: 3 },
  37: { category: 'investors_finance', gender: 'Man', ageRange: '30–39', regionHint: 5 },
  38: { category: 'investors_finance', gender: 'Woman', ageRange: '50–59', regionHint: 7 },
  39: { category: 'investors_finance', gender: 'Man', ageRange: '50–59', regionHint: 5 },
  40: { category: 'investors_finance', gender: 'Woman', ageRange: '30–39', regionHint: 0 },
  41: { category: 'investors_finance', gender: 'Woman', ageRange: '30–39', regionHint: 2 },
  42: { category: 'investors_finance', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  43: { category: 'investors_finance', gender: 'Man', ageRange: '40–49', regionHint: 0 },
  44: { category: 'investors_finance', gender: 'Woman', ageRange: '50–59', regionHint: 7 },
  45: { category: 'investors_finance', gender: 'Man', ageRange: '50–59', regionHint: 3 },
  46: { category: 'investors_finance', gender: 'Woman', ageRange: '40–49', regionHint: 6 },
  47: { category: 'investors_finance', gender: 'Man', ageRange: '22–29', regionHint: 0 },
  48: { category: 'investors_finance', gender: 'Woman', ageRange: '60–74', regionHint: 1 },

  // Batch 4: Customers & Citizens (NPC-0049..NPC-0064)
  49: { category: 'customers_citizens', gender: 'Woman', ageRange: '60–74', regionHint: 0 },
  50: { category: 'customers_citizens', gender: 'Man', ageRange: '40–49', regionHint: 2 },
  51: { category: 'customers_citizens', gender: 'Woman', ageRange: '22–29', regionHint: 3 },
  52: { category: 'customers_citizens', gender: 'Man', ageRange: '60–74', regionHint: 1 },
  53: { category: 'customers_citizens', gender: 'Woman', ageRange: '60–74', regionHint: 4 },
  54: { category: 'customers_citizens', gender: 'Woman', ageRange: '22–29', regionHint: 5 },
  55: { category: 'customers_citizens', gender: 'Man', ageRange: '50–59', regionHint: 4 },
  56: { category: 'customers_citizens', gender: 'Man', ageRange: '22–29', regionHint: 0 },
  57: { category: 'customers_citizens', gender: 'Woman', ageRange: '40–49', regionHint: 7 },
  58: { category: 'customers_citizens', gender: 'Man', ageRange: '60–74', regionHint: 6 },
  59: { category: 'customers_citizens', gender: 'Woman', ageRange: '40–49', regionHint: 0 },
  60: { category: 'customers_citizens', gender: 'Man', ageRange: '30–39', regionHint: 1 },
  61: { category: 'customers_citizens', gender: 'Man', ageRange: '60–74', regionHint: 3 },
  62: { category: 'customers_citizens', gender: 'Woman', ageRange: '22–29', regionHint: 4 },
  63: { category: 'customers_citizens', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  64: { category: 'customers_citizens', gender: 'Woman', ageRange: '60–74', regionHint: 2 },

  // Batch 5: Specialists & Professionals (NPC-0065..NPC-0080)
  65: { category: 'specialists_professionals', gender: 'Woman', ageRange: '50–59', regionHint: 0 },
  66: { category: 'specialists_professionals', gender: 'Man', ageRange: '30–39', regionHint: 2 },
  67: { category: 'specialists_professionals', gender: 'Woman', ageRange: '22–29', regionHint: 5 },
  68: { category: 'specialists_professionals', gender: 'Man', ageRange: '60–74', regionHint: 1 },
  69: { category: 'specialists_professionals', gender: 'Man', ageRange: '30–39', regionHint: 4 },
  70: { category: 'specialists_professionals', gender: 'Woman', ageRange: '40–49', regionHint: 5 },
  71: { category: 'specialists_professionals', gender: 'Man', ageRange: '30–39', regionHint: 0 },
  72: { category: 'specialists_professionals', gender: 'Woman', ageRange: '50–59', regionHint: 6 },
  73: { category: 'specialists_professionals', gender: 'Man', ageRange: '60–74', regionHint: 3 },
  74: { category: 'specialists_professionals', gender: 'Woman', ageRange: '40–49', regionHint: 7 },
  75: { category: 'specialists_professionals', gender: 'Man', ageRange: '50–59', regionHint: 4 },
  76: { category: 'specialists_professionals', gender: 'Woman', ageRange: '30–39', regionHint: 0 },
  77: { category: 'specialists_professionals', gender: 'Man', ageRange: '60–74', regionHint: 6 },
  78: { category: 'specialists_professionals', gender: 'Woman', ageRange: '30–39', regionHint: 5 },
  79: { category: 'specialists_professionals', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  80: { category: 'specialists_professionals', gender: 'Woman', ageRange: '40–49', regionHint: 3 },

  // Batch 6: Creators, Media & Community Leaders (NPC-0081..NPC-0096)
  81: { category: 'creators_media', gender: 'Woman', ageRange: '30–39', regionHint: 2 },
  82: { category: 'creators_media', gender: 'Man', ageRange: '30–39', regionHint: 3 },
  83: { category: 'creators_media', gender: 'Woman', ageRange: '22–29', regionHint: 0 },
  84: { category: 'creators_media', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  85: { category: 'creators_media', gender: 'Woman', ageRange: '30–39', regionHint: 4 },
  86: { category: 'creators_media', gender: 'Man', ageRange: '30–39', regionHint: 5 },
  87: { category: 'creators_media', gender: 'Man', ageRange: '30–39', regionHint: 6 },
  88: { category: 'creators_media', gender: 'Woman', ageRange: '22–29', regionHint: 7 },
  89: { category: 'creators_media', gender: 'Woman', ageRange: '40–49', regionHint: 3 },
  90: { category: 'creators_media', gender: 'Man', ageRange: '50–59', regionHint: 6 },
  91: { category: 'creators_media', gender: 'Man', ageRange: '22–29', regionHint: 0 },
  92: { category: 'creators_media', gender: 'Woman', ageRange: '30–39', regionHint: 4 },
  93: { category: 'creators_media', gender: 'Man', ageRange: '30–39', regionHint: 1 },
  94: { category: 'creators_media', gender: 'Woman', ageRange: '40–49', regionHint: 2 },
  95: { category: 'creators_media', gender: 'Man', ageRange: '22–29', regionHint: 0 },
  96: { category: 'creators_media', gender: 'Woman', ageRange: '50–59', regionHint: 7 },

  // Batch 7: Reference sheet inner crops (NPC-0097..NPC-0112)
  // Balanced across Suppliers (6), Institutional Officials (5), and Competitors & Rivals (5)
  97: { category: 'suppliers_services', gender: 'Man', ageRange: '60–74', regionHint: 7 },
  98: { category: 'competitors_rivals', gender: 'Woman', ageRange: '30–39', regionHint: 3 },
  99: { category: 'suppliers_services', gender: 'Man', ageRange: '50–59', regionHint: 0 },
  100: { category: 'suppliers_services', gender: 'Woman', ageRange: '30–39', regionHint: 2 },
  101: { category: 'institutional_officials', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  102: { category: 'competitors_rivals', gender: 'Woman', ageRange: '22–29', regionHint: 4 },
  103: { category: 'suppliers_services', gender: 'Man', ageRange: '60–74', regionHint: 1 },
  104: { category: 'institutional_officials', gender: 'Woman', ageRange: '50–59', regionHint: 0 },
  105: { category: 'competitors_rivals', gender: 'Man', ageRange: '30–39', regionHint: 6 },
  106: { category: 'suppliers_services', gender: 'Woman', ageRange: '30–39', regionHint: 7 },
  107: { category: 'institutional_officials', gender: 'Man', ageRange: '30–39', regionHint: 5 },
  108: { category: 'institutional_officials', gender: 'Woman', ageRange: '60–74', regionHint: 0 },
  109: { category: 'suppliers_services', gender: 'Man', ageRange: '50–59', regionHint: 7 },
  110: { category: 'competitors_rivals', gender: 'Woman', ageRange: '30–39', regionHint: 2 },
  111: { category: 'institutional_officials', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  112: { category: 'competitors_rivals', gender: 'Woman', ageRange: '22–29', regionHint: 0 },

  // Batch 8: Global cross-category studio portraits (NPC-0113..NPC-0128)
  113: { category: 'employees_workforce', gender: 'Man', ageRange: '30–39', regionHint: 0 },
  114: { category: 'business_executives', gender: 'Woman', ageRange: '40–49', regionHint: 4 },
  115: { category: 'specialists_professionals', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  116: { category: 'customers_citizens', gender: 'Woman', ageRange: '22–29', regionHint: 2 },
  117: { category: 'suppliers_services', gender: 'Woman', ageRange: '30–39', regionHint: 5 },
  118: { category: 'investors_finance', gender: 'Man', ageRange: '40–49', regionHint: 3 },
  119: { category: 'institutional_officials', gender: 'Woman', ageRange: '50–59', regionHint: 1 },
  120: { category: 'competitors_rivals', gender: 'Man', ageRange: '22–29', regionHint: 2 },
  121: { category: 'creators_media', gender: 'Man', ageRange: '40–49', regionHint: 6 },
  122: { category: 'employees_workforce', gender: 'Woman', ageRange: '30–39', regionHint: 5 },
  123: { category: 'business_executives', gender: 'Man', ageRange: '60–74', regionHint: 1 },
  124: { category: 'specialists_professionals', gender: 'Woman', ageRange: '22–29', regionHint: 4 },
  125: { category: 'customers_citizens', gender: 'Woman', ageRange: '40–49', regionHint: 7 },
  126: { category: 'suppliers_services', gender: 'Man', ageRange: '30–39', regionHint: 3 },
  127: { category: 'investors_finance', gender: 'Man', ageRange: '50–59', regionHint: 2 },
  128: { category: 'institutional_officials', gender: 'Woman', ageRange: '30–39', regionHint: 1 },

  // Batch 9: Global cross-category studio portraits (NPC-0129..NPC-0144)
  129: { category: 'competitors_rivals', gender: 'Man', ageRange: '40–49', regionHint: 4 },
  130: { category: 'creators_media', gender: 'Woman', ageRange: '30–39', regionHint: 1 },
  131: { category: 'employees_workforce', gender: 'Man', ageRange: '30–39', regionHint: 0 },
  132: { category: 'business_executives', gender: 'Woman', ageRange: '40–49', regionHint: 3 },
  133: { category: 'specialists_professionals', gender: 'Man', ageRange: '50–59', regionHint: 7 },
  134: { category: 'customers_citizens', gender: 'Woman', ageRange: '22–29', regionHint: 0 },
  135: { category: 'suppliers_services', gender: 'Man', ageRange: '40–49', regionHint: 5 },
  136: { category: 'investors_finance', gender: 'Woman', ageRange: '50–59', regionHint: 4 },
  137: { category: 'institutional_officials', gender: 'Woman', ageRange: '30–39', regionHint: 1 },
  138: { category: 'competitors_rivals', gender: 'Man', ageRange: '40–49', regionHint: 6 },
  139: { category: 'creators_media', gender: 'Man', ageRange: '50–59', regionHint: 1 },
  140: { category: 'employees_workforce', gender: 'Woman', ageRange: '30–39', regionHint: 0 },
  141: { category: 'business_executives', gender: 'Man', ageRange: '22–29', regionHint: 5 },
  142: { category: 'specialists_professionals', gender: 'Woman', ageRange: '40–49', regionHint: 1 },
  143: { category: 'customers_citizens', gender: 'Man', ageRange: '30–39', regionHint: 4 },
  144: { category: 'suppliers_services', gender: 'Woman', ageRange: '50–59', regionHint: 1 },

  // Batch 10: Global cross-category studio portraits (NPC-0145..NPC-0160)
  145: { category: 'investors_finance', gender: 'Woman', ageRange: '30–39', regionHint: 3 },
  146: { category: 'institutional_officials', gender: 'Man', ageRange: '30–39', regionHint: 1 },
  147: { category: 'competitors_rivals', gender: 'Woman', ageRange: '40–49', regionHint: 0 },
  148: { category: 'creators_media', gender: 'Man', ageRange: '50–59', regionHint: 4 },
  149: { category: 'employees_workforce', gender: 'Man', ageRange: '40–49', regionHint: 2 },
  150: { category: 'business_executives', gender: 'Woman', ageRange: '30–39', regionHint: 5 },
  151: { category: 'specialists_professionals', gender: 'Man', ageRange: '40–49', regionHint: 1 },
  152: { category: 'customers_citizens', gender: 'Woman', ageRange: '40–49', regionHint: 4 },
  153: { category: 'suppliers_services', gender: 'Man', ageRange: '30–39', regionHint: 3 },
  154: { category: 'investors_finance', gender: 'Woman', ageRange: '50–59', regionHint: 1 },
  155: { category: 'institutional_officials', gender: 'Man', ageRange: '22–29', regionHint: 0 },
  156: { category: 'competitors_rivals', gender: 'Woman', ageRange: '30–39', regionHint: 4 },
  157: { category: 'creators_media', gender: 'Man', ageRange: '50–59', regionHint: 5 },
  158: { category: 'employees_workforce', gender: 'Woman', ageRange: '22–29', regionHint: 1 },
  159: { category: 'business_executives', gender: 'Man', ageRange: '40–49', regionHint: 6 },
  160: { category: 'specialists_professionals', gender: 'Woman', ageRange: '50–59', regionHint: 1 },

  // Batch 11: Global cross-category studio portraits (NPC-0161..NPC-0176)
  161: { category: 'customers_citizens', gender: 'Man', ageRange: '50–59', regionHint: 2 },
  162: { category: 'suppliers_services', gender: 'Woman', ageRange: '40–49', regionHint: 5 },
  163: { category: 'investors_finance', gender: 'Woman', ageRange: '22–29', regionHint: 3 },
  164: { category: 'institutional_officials', gender: 'Man', ageRange: '40–49', regionHint: 1 },
  165: { category: 'competitors_rivals', gender: 'Man', ageRange: '30–39', regionHint: 4 },
  166: { category: 'creators_media', gender: 'Woman', ageRange: '40–49', regionHint: 1 },
  167: { category: 'employees_workforce', gender: 'Woman', ageRange: '30–39', regionHint: 2 },
  168: { category: 'business_executives', gender: 'Man', ageRange: '50–59', regionHint: 3 },
  169: { category: 'specialists_professionals', gender: 'Woman', ageRange: '30–39', regionHint: 1 },
  170: { category: 'customers_citizens', gender: 'Man', ageRange: '50–59', regionHint: 5 },
  171: { category: 'suppliers_services', gender: 'Woman', ageRange: '60–74', regionHint: 6 },
  172: { category: 'investors_finance', gender: 'Man', ageRange: '30–39', regionHint: 3 },
  173: { category: 'institutional_officials', gender: 'Man', ageRange: '40–49', regionHint: 1 },
  174: { category: 'competitors_rivals', gender: 'Woman', ageRange: '40–49', regionHint: 2 },
  175: { category: 'creators_media', gender: 'Man', ageRange: '22–29', regionHint: 4 },
  176: { category: 'employees_workforce', gender: 'Man', ageRange: '50–59', regionHint: 3 },

  // Batch 12: Global cross-category studio portraits (NPC-0177..NPC-0192)
  177: { category: 'business_executives', gender: 'Man', ageRange: '30–39', regionHint: 4 },
  178: { category: 'specialists_professionals', gender: 'Woman', ageRange: '50–59', regionHint: 1 },
  179: { category: 'customers_citizens', gender: 'Man', ageRange: '40–49', regionHint: 5 },
  180: { category: 'suppliers_services', gender: 'Woman', ageRange: '30–39', regionHint: 6 },
  181: { category: 'investors_finance', gender: 'Man', ageRange: '60–74', regionHint: 1 },
  182: { category: 'institutional_officials', gender: 'Man', ageRange: '22–29', regionHint: 4 },
  183: { category: 'competitors_rivals', gender: 'Man', ageRange: '40–49', regionHint: 1 },
  184: { category: 'creators_media', gender: 'Woman', ageRange: '22–29', regionHint: 0 },
  185: { category: 'employees_workforce', gender: 'Woman', ageRange: '30–39', regionHint: 1 },
  186: { category: 'business_executives', gender: 'Man', ageRange: '40–49', regionHint: 3 },
  187: { category: 'specialists_professionals', gender: 'Woman', ageRange: '50–59', regionHint: 2 },
  188: { category: 'customers_citizens', gender: 'Man', ageRange: '30–39', regionHint: 7 },
  189: { category: 'suppliers_services', gender: 'Woman', ageRange: '40–49', regionHint: 3 },
  190: { category: 'investors_finance', gender: 'Woman', ageRange: '30–39', regionHint: 1 },
  191: { category: 'institutional_officials', gender: 'Man', ageRange: '50–59', regionHint: 4 },
  192: { category: 'competitors_rivals', gender: 'Man', ageRange: '30–39', regionHint: 5 },

  // Batch 13: Global cross-category studio portraits (NPC-0193..NPC-0208)
  193: { category: 'creators_media', gender: 'Woman', ageRange: '30–39', regionHint: 6 },
  194: { category: 'employees_workforce', gender: 'Woman', ageRange: '40–49', regionHint: 1 },
  195: { category: 'business_executives', gender: 'Woman', ageRange: '50–59', regionHint: 4 },
  196: { category: 'specialists_professionals', gender: 'Man', ageRange: '30–39', regionHint: 7 },
  197: { category: 'customers_citizens', gender: 'Woman', ageRange: '40–49', regionHint: 2 },
  198: { category: 'suppliers_services', gender: 'Man', ageRange: '40–49', regionHint: 4 },
  199: { category: 'investors_finance', gender: 'Man', ageRange: '30–39', regionHint: 1 },
  200: { category: 'institutional_officials', gender: 'Woman', ageRange: '50–59', regionHint: 0 },
  201: { category: 'competitors_rivals', gender: 'Man', ageRange: '40–49', regionHint: 1 },
  202: { category: 'creators_media', gender: 'Woman', ageRange: '22–29', regionHint: 5 },
  203: { category: 'employees_workforce', gender: 'Man', ageRange: '30–39', regionHint: 3 },
  204: { category: 'business_executives', gender: 'Woman', ageRange: '40–49', regionHint: 1 },
  205: { category: 'specialists_professionals', gender: 'Man', ageRange: '40–49', regionHint: 4 },
  206: { category: 'customers_citizens', gender: 'Woman', ageRange: '60–74', regionHint: 2 },
  207: { category: 'suppliers_services', gender: 'Woman', ageRange: '30–39', regionHint: 1 },
  208: { category: 'investors_finance', gender: 'Woman', ageRange: '40–49', regionHint: 6 },
};

const TARGET_COUNTS: readonly { id: NpcCategoryId; count: number }[] = [
  { id: 'employees_workforce', count: 100 },
  { id: 'business_executives', count: 70 },
  { id: 'specialists_professionals', count: 70 },
  { id: 'customers_citizens', count: 80 },
  { id: 'suppliers_services', count: 50 },
  { id: 'investors_finance', count: 40 },
  { id: 'institutional_officials', count: 30 },
  { id: 'competitors_rivals', count: 30 },
  { id: 'creators_media', count: 30 },
];

const FIRST_NAMES_WOMAN: readonly string[] = [
  'Mei-Ling', 'Naomi', 'Sora', 'Yuki', 'Hana', 'Keiko', 'Lin', 'Min-Ji',
  'Claire', 'Sophie', 'Freya', 'Astrid', 'Camille', 'Nora', 'Ingrid', 'Elise',
  'Zainab', 'Amina', 'Tessa', 'Nadia', 'Kemi', 'Folake', 'Dalia', 'Imani',
  'Ananya', 'Kavita', 'Meera', 'Divya', 'Roshni', 'Shruti', 'Deepa', 'Lakshmi',
  'Lucia', 'Sofia', 'Valeria', 'Mariana', 'Isabel', 'Renata', 'Beatriz', 'Ximena',
  'Layla', 'Yasmin', 'Salma', 'Rania', 'Dina', 'Farida', 'Samira', 'Noura',
  'Simone', 'Brianna', 'Monique', 'Talia', 'Kendall', 'Jordan', 'Rachel', 'Meredith',
  'Heidi', 'Greta', 'Anika', 'Katrin', 'Linnea', 'Solveig', 'Maja', 'Signe',
];

const FIRST_NAMES_MAN: readonly string[] = [
  'Kenji', 'Hiroshi', 'Wei', 'Jun', 'Takumi', 'Min-Ho', 'Arjun', 'Rohan',
  'Vikram', 'Siddharth', 'Karthik', 'Nikhil', 'DEV', 'Pranav', 'Rajiv', 'Harshad',
  'Kwame', 'Tunde', 'Samuel', 'Chidi', 'Jabari', 'Kofi', 'Malik', 'Darius',
  'Martin', 'Lukas', 'Jonas', 'Stefan', 'Henrik', 'David', 'Peter', 'Callum',
  'Mateo', 'Diego', 'Rafael', 'Carlos', 'Tomas', 'Gabriel', 'Bruno', 'Andres',
  'Tariq', 'Omar', 'Karim', 'Rami', 'Nasser', 'Faisal', 'Ziad', 'Adel',
  'Malcolm', 'Caleb', 'Grant', 'Victor', 'Owen', 'Patrick', 'Trevor', 'Miles',
  'Erik', 'Magnus', 'Anders', 'Mikkel', 'Soren', 'Bram', 'Jasper', 'Alistair',
].map((n) => (n === 'DEV' ? 'Dev' : n));

const FIRST_NAMES_NONBINARY: readonly string[] = [
  'Rowan', 'Quinn', 'Avery', 'Sage', 'Morgan', 'Finley', 'Remy', 'Sasha',
  'Devon', 'Alexis', 'Kieran', 'Taylor', 'Casey', 'Jordan', 'Ellis', 'Linden',
];

const LAST_NAMES: readonly string[] = [
  'Takahashi', 'Watanabe', 'Tanaka', 'Sato', 'Chen', 'Lin', 'Park', 'Kim',
  'Hwang', 'Nakamura', 'Suzuki', 'Kato', 'Morita', 'Yamamoto', 'Cho', 'Lim',
  'Moreau', 'Laurent', 'Lefevre', 'Dupont', 'Bernard', 'Mercier', 'Fontaine', 'Roux',
  'Mensah', 'Adeyemi', 'Diallo', 'Osei', 'Nwosu', 'Balogun', 'Mbeki', 'Toure',
  'Kulkarni', 'Desai', 'Mehta', 'Iyer', 'Reddy', 'Kapoor', 'Malhotra', 'Chatterjee',
  'Rao', 'Menon', 'Bose', 'Joshi', 'Sen', 'Patel', 'Verma', 'Bhatt',
  'Navarro', 'Vargas', 'Castillo', 'Ortega', 'Mendez', 'Salazar', 'Rios', 'Delgado',
  'Herrera', 'Paredes', 'Almeida', 'Silva', 'Pereira', 'Costa', 'Duarte', 'Rocha',
  'Haddad', 'Khoury', 'Nassar', 'Mansour', 'Darwish', 'Saleh', 'Farooq', 'Hamid',
  'Al-Rashid', 'Karam', 'Barakat', 'Youssef', 'Sabbagh', 'Aziz', 'Rahim', 'Tawfik',
  'Lindholm', 'Bergstrom', 'Solberg', 'Holm', 'Nystrom', 'Halvorsen', 'Dahl', 'Ekstrom',
  'Richter', 'Bauer', 'Hoffmann', 'Wagner', 'Keller', 'Vogel', 'Hartmann', 'Brenner',
  'McAllister', 'Gallagher', 'Donovan', 'Sinclair', 'Campbell', 'Fraser', 'Morrison', 'Kerr',
  'Coleman', 'Harrison', 'Bennett', 'Thornton', 'Prescott', 'Waverly', 'Hawthorne', 'Cromwell',
  'Oduor', 'Kamau', 'Wanjiku', 'Njoroge', 'Dlamini', 'Khumalo', 'Boateng', 'Appiah',
  'Ziegler', 'Fischer', 'Meyer', 'Novak', 'Kovac', 'Horvat', 'Bielski', 'Petrov',
];

const REGIONS: readonly { region: string; cities: readonly string[]; tz: string }[] = [
  { region: 'East Asia', cities: ['Tokyo', 'Seoul', 'Taipei', 'Osaka', 'Busan'], tz: 'UTC+9' },
  { region: 'Western Europe', cities: ['London', 'Zurich', 'Paris', 'Amsterdam', 'Dublin'], tz: 'UTC+1' },
  { region: 'Sub-Saharan Africa', cities: ['Lagos', 'Nairobi', 'Accra', 'Cape Town', 'Kigali'], tz: 'UTC+2' },
  { region: 'South Asia', cities: ['Mumbai', 'Bengaluru', 'Hyderabad', 'Chennai', 'Pune'], tz: 'UTC+5:30' },
  { region: 'Latin America', cities: ['São Paulo', 'Mexico City', 'Bogotá', 'Santiago', 'Montevideo'], tz: 'UTC-3' },
  { region: 'MENA', cities: ['Dubai', 'Abu Dhabi', 'Amman', 'Riyadh', 'Cairo'], tz: 'UTC+4' },
  { region: 'North America', cities: ['New York', 'Toronto', 'Chicago', 'San Francisco', 'Montreal'], tz: 'UTC-5' },
  { region: 'Northern Europe', cities: ['Stockholm', 'Oslo', 'Copenhagen', 'Helsinki', 'Rotterdam'], tz: 'UTC+1' },
];

const OCCUPATIONS_BY_CATEGORY: Record<NpcCategoryId, readonly { title: string; role: string; level: NpcMasterProfile['professionalLevel']; sector: SectorId }[]> = {
  employees_workforce: [
    { title: 'Operations Shift Lead', role: 'Coordinates floor throughput and handoff readiness', level: 'Lead', sector: 'manufacturing' },
    { title: 'Supply Chain Coordinator', role: 'Tracks inbound freight and inventory balancing', level: 'Mid-Level', sector: 'logistics' },
    { title: 'Quality Assurance Inspector', role: 'Audits batch tolerances and compliance records', level: 'Mid-Level', sector: 'manufacturing' },
    { title: 'Site Safety Specialist', role: 'Enforces hazard protocols and crew certifications', level: 'Senior', sector: 'utilities' },
    { title: 'Facilities Maintenance Technician', role: 'Maintains power, HVAC, and core plant equipment', level: 'Associate', sector: 'realestate' },
    { title: 'Customer Operations Associate', role: 'Resolves escalated accounts and SLA inquiries', level: 'Associate', sector: 'services' },
    { title: 'Production Line Supervisor', role: 'Schedules crews against daily output targets', level: 'Lead', sector: 'food' },
    { title: 'Grid Control Operator', role: 'Monitors load distribution and outage recovery', level: 'Senior', sector: 'energy' },
    { title: 'Retail Floor Manager', role: 'Oversees branch merchandising and shift staffing', level: 'Mid-Level', sector: 'retail' },
    { title: 'Systems Support Engineer', role: 'Keeps internal terminals and networks resilient', level: 'Mid-Level', sector: 'tech' },
  ],
  business_executives: [
    { title: 'Managing Director', role: 'Directs regional P&L and multi-unit strategy', level: 'Executive', sector: 'professional' },
    { title: 'Founder & Principal', role: 'Builds privately held operating enterprises', level: 'Principal', sector: 'tech' },
    { title: 'VP of Global Operations', role: 'Aligns factory capacity with trade routes', level: 'Executive', sector: 'logistics' },
    { title: 'Chief Commercial Officer', role: 'Grows enterprise partnerships and key accounts', level: 'Executive', sector: 'retail' },
    { title: 'Hospitality Group President', role: 'Stewards flagship properties and service quality', level: 'Executive', sector: 'food' },
    { title: 'Industrial Holdings CEO', role: 'Oversees capital allocation across heavy plants', level: 'Executive', sector: 'manufacturing' },
    { title: 'Healthcare Network Director', role: 'Expands clinical capacity and patient access', level: 'Executive', sector: 'healthcare' },
    { title: 'Aerospace Program Executive', role: 'Coordinates long-cycle propulsion contracts', level: 'Executive', sector: 'aerospace' },
  ],
  specialists_professionals: [
    { title: 'Principal Structural Engineer', role: 'Certifies seismic and industrial facility designs', level: 'Principal', sector: 'realestate' },
    { title: 'Clinical Research Physician', role: 'Leads phase trials and protocol safety reviews', level: 'Senior', sector: 'healthcare' },
    { title: 'Regulatory Compliance Counsel', role: 'Interprets cross-border corporate filings', level: 'Senior', sector: 'professional' },
    { title: 'Bioprocess Scientist', role: 'Optimizes cellular synthesis and lab yields', level: 'Lead', sector: 'frontier_biotech' },
    { title: 'Propulsion Systems Architect', role: 'Designs reusable launch and turbine hardware', level: 'Principal', sector: 'aerospace' },
    { title: 'Grid Storage Engineer', role: 'Balances utility-scale battery deployments', level: 'Senior', sector: 'energy' },
    { title: 'Distributed Systems Architect', role: 'Hardens high-availability core infrastructure', level: 'Lead', sector: 'tech' },
    { title: 'Forensic Tax Specialist', role: 'Reviews multi-jurisdiction audit disclosures', level: 'Senior', sector: 'finance' },
  ],
  customers_citizens: [
    { title: 'Independent Architect', role: 'Commissions materials and residential renovations', level: 'Senior', sector: 'realestate' },
    { title: 'Secondary School Educator', role: 'Shapes household demand for education & media', level: 'Mid-Level', sector: 'education_media' },
    { title: 'Neighborhood Grocer Patron', role: 'Frequent retail and fresh-food consumer voice', level: 'Associate', sector: 'food' },
    { title: 'Hospitality Entrepreneur', role: 'Runs a small family bistro and catering desk', level: 'Mid-Level', sector: 'food' },
    { title: 'Freelance Industrial Designer', role: 'Purchases software, hardware, and studio goods', level: 'Mid-Level', sector: 'services' },
    { title: 'Municipal Transit Commuter', role: 'Relies on reliable urban mobility and utilities', level: 'Associate', sector: 'utilities' },
    { title: 'Community Clinic Coordinator', role: 'Connects residents with essential care services', level: 'Mid-Level', sector: 'healthcare' },
    { title: 'Independent Bookshop Owner', role: 'Curates local culture and consumer spending trends', level: 'Mid-Level', sector: 'retail' },
  ],
  suppliers_services: [
    { title: 'Master Mariner & Freight Captain', role: 'Commands transoceanic bulk and container vessels', level: 'Principal', sector: 'logistics' },
    { title: 'Aviation Cargo Captain', role: 'Operates priority intercontinental freight corridors', level: 'Senior', sector: 'aerospace' },
    { title: 'Raw Materials Procurement Lead', role: 'Supplies refined metals and polymers on contract', level: 'Lead', sector: 'manufacturing' },
    { title: 'Cold-Chain Fleet Operator', role: 'Guarantees perishable food transit integrity', level: 'Mid-Level', sector: 'food' },
    { title: 'Industrial Maintenance Contractor', role: 'Services turbines, cranes, and backup generators', level: 'Senior', sector: 'energy' },
    { title: 'Port Stevedore Coordinator', role: 'Schedules berth unloading and customs staging', level: 'Lead', sector: 'logistics' },
    { title: 'Precision Tooling Vendor', role: 'Fabricates CNC dies and specialty fixtures', level: 'Senior', sector: 'manufacturing' },
    { title: 'Facilities Security Partner', role: 'Manages site access and asset protection SLAs', level: 'Mid-Level', sector: 'services' },
  ],
  investors_finance: [
    { title: 'Infrastructure Fund Partner', role: 'Allocates long-duration capital to utilities & ports', level: 'Principal', sector: 'finance' },
    { title: 'Credit Risk Underwriter', role: 'Assesses corporate covenant strength and liquidity', level: 'Senior', sector: 'finance' },
    { title: 'Venture Capital Director', role: 'Backs applied biotech and industrial software teams', level: 'Executive', sector: 'tech' },
    { title: 'Sovereign Allocation Analyst', role: 'Tracks macro rate shifts and FX reserve hedging', level: 'Mid-Level', sector: 'finance' },
    { title: 'M&A Advisory Vice President', role: 'Structures cross-border divestitures and buyouts', level: 'Executive', sector: 'professional' },
    { title: 'Fixed Income Portfolio Manager', role: 'Prices municipal and industrial debt issues', level: 'Lead', sector: 'finance' },
    { title: 'Equity Research Strategist', role: 'Publishes earnings models on global operators', level: 'Senior', sector: 'finance' },
    { title: 'Family Office Chief Investment Officer', role: 'Balances multi-generational capital preservation', level: 'Executive', sector: 'finance' },
  ],
  institutional_officials: [
    { title: 'Port Authority Commissioner', role: 'Oversees harbor tariffs and vessel throughput', level: 'Executive', sector: 'logistics' },
    { title: 'Environmental Standards Auditor', role: 'Inspects emissions permits and water treatment', level: 'Senior', sector: 'utilities' },
    { title: 'Financial Markets Regulator', role: 'Monitors market transparency and disclosure rules', level: 'Executive', sector: 'finance' },
    { title: 'Civil Aviation Inspector', role: 'Certifies fleet safety and route airworthiness', level: 'Senior', sector: 'aerospace' },
    { title: 'Public Health Policy Director', role: 'Coordinates clinic licensing and emergency stocks', level: 'Executive', sector: 'healthcare' },
    { title: 'Urban Zoning Board Chair', role: 'Evaluates commercial land permits and transit access', level: 'Principal', sector: 'realestate' },
    { title: 'Energy Grid Standards Lead', role: 'Sets interconnection and reliability benchmarks', level: 'Lead', sector: 'energy' },
  ],
  competitors_rivals: [
    { title: 'Challenger Holding CEO', role: 'Competes directly for regional logistics contracts', level: 'Executive', sector: 'logistics' },
    { title: 'Growth Venture Co-Founder', role: 'Targets mid-market enterprise software customers', level: 'Executive', sector: 'tech' },
    { title: 'Private Retail Chain Director', role: 'Expands store footprints in overlapping corridors', level: 'Executive', sector: 'retail' },
    { title: 'Industrial Consortium Strategist', role: 'Bids on sovereign energy and plant tenders', level: 'Senior', sector: 'energy' },
    { title: 'Biotech Spinout President', role: 'Races to commercialize next-gen diagnostics', level: 'Executive', sector: 'frontier_biotech' },
    { title: 'Boutique Merchant Banker', role: 'Pitches rival syndicate financing terms', level: 'Senior', sector: 'finance' },
  ],
  creators_media: [
    { title: 'Global Economics Columnist', role: 'Covers industrial shifts and corporate governance', level: 'Senior', sector: 'education_media' },
    { title: 'Documentary Producer', role: 'Chronicles ports, factories, and civic transitions', level: 'Lead', sector: 'education_media' },
    { title: 'Independent Industry Analyst', role: 'Publishes weekly deep dives on supply chains', level: 'Senior', sector: 'professional' },
    { title: 'Community Forum Organizer', role: 'Convenes local founders and neighborhood advocates', level: 'Mid-Level', sector: 'services' },
    { title: 'Digital Media Creator', role: 'Produces educational briefings on personal finance', level: 'Mid-Level', sector: 'education_media' },
    { title: 'Architectural Critic & Author', role: 'Reviews urban developments and public infrastructure', level: 'Senior', sector: 'realestate' },
    { title: 'Trade Podcast Host', role: 'Interviews operators, engineers, and regulators', level: 'Mid-Level', sector: 'education_media' },
  ],
};

const ORGANIZATIONS_BY_CATEGORY: Record<NpcCategoryId, readonly string[]> = {
  employees_workforce: ['Meridian Works', 'Northgate Logistics', 'Helios Power Grid', 'Harborline Freight', 'Solstice Foods', 'Clearwater Utilities', 'Apex Fabrication', 'Redwood Retail Group'],
  business_executives: ['Aurelia Industrial Holdings', 'Caledonia Trade Group', 'Kestrel Aerospace', 'Vanguard Maritime', 'Pacific Horizon Corp', 'Alder & Pine Hospitality', 'Stratos Manufacturing', 'Veritas Health Systems'],
  specialists_professionals: ['Halcyon Structural Partners', 'Alderbrook Clinical Lab', 'Vellum Legal Advisory', 'Helix BioSystems', 'Orbital Mechanics Lab', 'Gridline Energy Research', 'Cobalt Systems Guild', 'Mercer-Vogel Assurance'],
  customers_citizens: ['Civic Resident Network', 'Harbour Quarter Guild', 'Independent Studio Practice', 'Metro Commons Cooperative', 'Riverfront Households', 'Alder Street Collective', 'Beacon Hill Readers', 'Neighborhood Care Alliance'],
  suppliers_services: ['Pelagic Maritime Lines', 'Skybridge Cargo Services', 'Ironclad Metallurgy', 'Glacier Cold-Chain', 'Boreal Turbine Service', 'Eastport Terminal Co.', 'Precision Die Works', 'Sentinel Site Services'],
  investors_finance: ['Helvetia Capital Partners', 'Boreal Credit Fund', 'Meridian Venture Group', 'Crownbridge Asset Mgmt', 'Silverline Advisory', 'Keystone Fixed Income', 'Equinox Equity Research', 'Alderbrook Family Office'],
  institutional_officials: ['Global Maritime Commission', 'Civic Standards Bureau', 'Exchange Oversight Board', 'Civil Airworthiness Office', 'Metropolitan Health Council', 'Urban Planning Commission', 'National Grid Authority'],
  competitors_rivals: ['Kuroshio Holdings', 'Obsidian Cloud Labs', 'Crestview Retail Corp', 'Titan Energy Syndicate', 'NovaGene Therapeutics', 'Pinnacle Merchant Group'],
  creators_media: ['The Global Ledger', 'Meridian Documentary Unit', 'Supply Chain Dispatch', 'Civic Bridge Forum', 'Atelier Finance Media', 'Urban Form Quarterly', 'Operators Roundtable'],
};

const PERSONALITY_POOLS: readonly (readonly string[])[] = [
  ['Pragmatic', 'Methodical', 'Loyal'],
  ['Curious', 'Adaptable', 'Generous'],
  ['Reserved', 'Observant', 'Principled'],
  ['Ambitious', 'Decisive', 'Fair-minded'],
  ['Patient', 'Reflective', 'Steady'],
  ['Candid', 'Energetic', 'Resourceful'],
  ['Diplomatic', 'Thoughtful', 'Composed'],
  ['Skeptical', 'Analytical', 'Reliable'],
];

const COMMUNICATION_STYLES: readonly NpcCommunicationStyle[] = [
  'Direct & concise',
  'Warm & conversational',
  'Analytical & measured',
  'Diplomatic & formal',
  'Curious & expressive',
  'Reserved & observant',
];

const SOCIAL_PREFERENCES: readonly NpcMasterProfile['socialPreference'][] = [
  'One-on-one',
  'Small gatherings',
  'Professional briefings',
  'Community forums',
  'Quiet correspondence',
];

const STRENGTHS_POOL: readonly string[] = [
  'Long-term planning', 'Reading subtle cues', 'Calm under pressure', 'Honest feedback',
  'Cross-cultural fluency', 'Remembering commitments', 'Spotting operational bottlenecks', 'Building consensus',
  'Financial discipline', 'Patient mentorship', 'Clear written briefs', 'Resourcefulness',
];

const WEAKNESSES_POOL: readonly string[] = [
  'Slow to trust newcomers', 'Dislikes rushed decisions', 'Overcommits to work', 'Blunt in tense debates',
  'Guarded about personal life', 'Impatient with vague plans', 'Perfectionistic on details', 'Unreachable on weekends',
];

const INTERESTS_POOL: readonly string[] = [
  'Maritime history', 'Urban architecture', 'Renewable grids', 'Sustainable agriculture',
  'Independent cinema', 'Industrial design', 'Global trade routes', 'Classical chamber music',
  'Public libraries', 'Applied robotics', 'Macroeconomics', 'Heritage craftsmanship',
  'Regional cuisine', 'Climate resilience', 'Civic transit', 'Photography',
];

const HOBBIES_POOL: readonly string[] = [
  'Early-morning rowing', 'Sourdough baking', 'Analog film photography', 'Long-distance cycling',
  'Woodworking', 'Collecting vintage maps', 'Trail hiking', 'Chess endgames',
  'Botanical gardening', 'Ceramic pottery', 'Sailing coastal routes', 'Calligraphy',
  'Pour-over coffee roasting', 'Volunteer tutoring', 'Acoustic guitar', 'Marathon training',
];

const SKILLS_POOL: readonly string[] = [
  'Contract Negotiation', 'Operational Audits', 'Budget Forecasting', 'Supply Coordination',
  'Stakeholder Alignment', 'Risk Modeling', 'Regulatory Filing', 'Process Optimization',
  'Team Leadership', 'Cross-Border Logistics', 'Technical Documentation', 'Market Intelligence',
  'Quality Systems', 'Public Speaking', 'Capital Allocation', 'Vendor Management',
];

const AMBITIONS_POOL: readonly string[] = [
  'Build an institution that outlasts market cycles',
  'Mentor the next generation of regional operators',
  'Launch an independent advisory practice with selective clients',
  'Modernize legacy supply chains with lower waste',
  'Retire comfortably beside the coast with a quiet workshop',
  'Publish a comprehensive monograph on real-economy resilience',
  'Expand essential infrastructure access across underserved districts',
  'Maintain complete integrity while scaling complex teams',
];

const BOUNDARY_NOTES: readonly string[] = [
  'Values unhurried follow-ups over frequent unscheduled check-ins.',
  'Keeps business favors separate from personal friendship.',
  'Prefers concise agendas before committing to meetings.',
  'Dislikes aggressive sales pitches during personal conversations.',
  'Expects promises to be honored before offering deeper trust.',
  'Responds thoughtfully but avoids rushing into close alliances.',
];

const DEFAULT_CATEGORY_MAP: Record<NpcCategoryId, Exclude<NpcContactCategory, 'all'>> = {
  employees_workforce: 'operations',
  business_executives: 'business',
  specialists_professionals: 'advisory',
  customers_citizens: 'personal',
  suppliers_services: 'operations',
  investors_finance: 'finance',
  institutional_officials: 'advisory',
  competitors_rivals: 'rival',
  creators_media: 'community',
};

const SECTOR_LABEL_MAP = new Map<SectorId, string>(SECTORS.map((s) => [s.id, s.name]));

const RESERVED_EXISTING_NAMES = new Set<string>([
  ...BPE_NPC_REGISTRY.map((n) => n.name.toLowerCase()),
  ...DEFAULT_EXECUTIVE_CONTACTS.map((c) => c.name.toLowerCase()),
]);

function hashSeed(input: number): number {
  let x = (input ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function makeInitials(fullName: string): string {
  const parts = fullName.replace(/[^A-Za-z\s-]/g, '').split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function pickUniquePair<T>(pool: readonly T[], seed: number): readonly [T, T] {
  const a = pool[seed % pool.length];
  let bIdx = (seed * 7 + 3) % pool.length;
  if (bIdx === seed % pool.length) bIdx = (bIdx + 1) % pool.length;
  return [a, pool[bIdx]];
}

function buildCategoryQueue(): NpcCategoryId[] {
  // First 208 slots follow the exact verified portrait batch hints.
  const queue: NpcCategoryId[] = [];
  const remaining: Record<NpcCategoryId, number> = {
    employees_workforce: 100,
    business_executives: 70,
    specialists_professionals: 70,
    customers_citizens: 80,
    suppliers_services: 50,
    investors_finance: 40,
    institutional_officials: 30,
    competitors_rivals: 30,
    creators_media: 30,
  };

  for (let i = 1; i <= 208; i++) {
    const cat = VERIFIED_PORTRAIT_HINTS[i].category;
    queue.push(cat);
    remaining[cat] -= 1;
  }

  // Remaining 292 slots distributed strictly to satisfy exact target totals (500 total).
  let added = true;
  while (added) {
    added = false;
    for (const entry of TARGET_COUNTS) {
      if (remaining[entry.id] > 0) {
        queue.push(entry.id);
        remaining[entry.id] -= 1;
        added = true;
      }
    }
  }
  return queue;
}

function generatePopulation(): readonly NpcMasterProfile[] {
  const categories = buildCategoryQueue();
  const usedNames = new Set<string>(RESERVED_EXISTING_NAMES);
  const profiles: NpcMasterProfile[] = [];

  for (let i = 0; i < 500; i++) {
    const idx1 = i + 1;
    const id = formatNpcId(idx1);
    const seed = hashSeed(idx1 * 2654435761);
    const category = categories[i];
    const hint = VERIFIED_PORTRAIT_HINTS[idx1];

    const gender: NpcGenderPresentation = hint
      ? hint.gender
      : seed % 17 === 0
      ? 'Non-binary'
      : seed % 2 === 0
      ? 'Woman'
      : 'Man';

    const firstPool =
      gender === 'Woman'
        ? FIRST_NAMES_WOMAN
        : gender === 'Man'
        ? FIRST_NAMES_MAN
        : FIRST_NAMES_NONBINARY;

    // Guarantee globally unique full name with zero collision with BPE/Executive Inbox.
    let attempt = 0;
    let firstName = firstPool[(seed + idx1 * 3) % firstPool.length];
    let lastName = LAST_NAMES[(hashSeed(seed + 19) + idx1 * 5) % LAST_NAMES.length];
    let fullName = `${firstName} ${lastName}`;
    while (usedNames.has(fullName.toLowerCase())) {
      attempt += 1;
      firstName = firstPool[(seed + attempt * 11 + idx1) % firstPool.length];
      lastName = LAST_NAMES[(hashSeed(seed + attempt * 29) + attempt * 13) % LAST_NAMES.length];
      fullName = `${firstName} ${lastName}`;
    }
    usedNames.add(fullName.toLowerCase());

    const ageRanges: readonly NpcAgeRange[] = ['22–29', '30–39', '40–49', '50–59', '60–74'];
    const ageRange = hint ? hint.ageRange : ageRanges[hashSeed(seed + 41) % ageRanges.length];

    const regionObj = REGIONS[hint ? hint.regionHint % REGIONS.length : hashSeed(seed + 53) % REGIONS.length];
    const city = regionObj.cities[hashSeed(seed + 67) % regionObj.cities.length];

    const occPool = OCCUPATIONS_BY_CATEGORY[category];
    const occ = occPool[hashSeed(seed + 79) % occPool.length];
    const orgPool = ORGANIZATIONS_BY_CATEGORY[category];
    const organization = orgPool[hashSeed(seed + 97) % orgPool.length];

    const traits = PERSONALITY_POOLS[hashSeed(seed + 109) % PERSONALITY_POOLS.length];
    const communicationStyle = COMMUNICATION_STYLES[hashSeed(seed + 127) % COMMUNICATION_STYLES.length];
    const socialPreference = SOCIAL_PREFERENCES[hashSeed(seed + 139) % SOCIAL_PREFERENCES.length];
    const [strengthA, strengthB] = pickUniquePair(STRENGTHS_POOL, hashSeed(seed + 151));
    const [weaknessA] = pickUniquePair(WEAKNESSES_POOL, hashSeed(seed + 163));
    const [interestA, interestB] = pickUniquePair(INTERESTS_POOL, hashSeed(seed + 179));
    const [hobbyA, hobbyB] = pickUniquePair(HOBBIES_POOL, hashSeed(seed + 193));
    const [skillA, skillB] = pickUniquePair(SKILLS_POOL, hashSeed(seed + 211));
    const ambition = AMBITIONS_POOL[hashSeed(seed + 227) % AMBITIONS_POOL.length];
    const boundaryNote = BOUNDARY_NOTES[hashSeed(seed + 239) % BOUNDARY_NOTES.length];

    const trustTendency = Number((0.28 + ((hashSeed(seed + 251) % 58) / 100)).toFixed(2));
    const cooperationTendency = Number((0.32 + ((hashSeed(seed + 263) % 58) / 100)).toFixed(2));

    const startHour = 7 + (hashSeed(seed + 277) % 4); // 7..10
    const endHour = 17 + (hashSeed(seed + 283) % 5); // 17..21
    const preferredDays =
      seed % 3 === 0 ? 'Mon–Fri' : seed % 3 === 1 ? 'Tue–Sat' : 'Mon–Thu · Flexible Fri';

    const industryLabel = SECTOR_LABEL_MAP.get(occ.sector) ?? occ.sector;
    const isProfessionalRole = category !== 'customers_citizens';

    const biography = `${fullName} serves as ${occ.title} at ${organization} in ${city}, ${regionObj.region}. Known among colleagues for being ${traits[0].toLowerCase()} and ${traits[1].toLowerCase()}, ${firstName} ${occ.role.charAt(0).toLowerCase()}${occ.role.slice(1)}.`;
    const background = `Built a career across ${industryLabel.toLowerCase()} operations in ${regionObj.region}, balancing practical execution with long-term relationships rooted in ${interestA.toLowerCase()}.`;
    const routineSummary = `Typically begins with quiet review at ${String(startHour).padStart(2, '0')}:00, handles field or desk briefings midday, and wraps up around ${String(endHour).padStart(2, '0')}:00 (${regionObj.tz}).`;

    profiles.push({
      id,
      fullName,
      displayName: fullName,
      initials: makeInitials(fullName),
      portrait: getPortraitAssetRef(id, idx1),
      genderPresentation: gender,
      ageRange,
      region: regionObj.region,
      city,
      biography,

      category,
      occupation: occ.title,
      industry: occ.sector,
      industryLabel,
      professionalLevel: occ.level,
      organization,
      businessAffiliation: `${organization} · ${industryLabel}`,
      skills: [skillA, skillB],
      expertise: `${industryLabel} · ${occ.title}`,
      economicRole: occ.role,

      personalityTraits: traits,
      communicationStyle,
      socialPreference,
      strengths: [strengthA, strengthB],
      weaknesses: [weaknessA],
      trustTendency,
      cooperationTendency,

      background,
      personalAmbitions: ambition,
      interests: [interestA, interestB],
      hobbies: [hobbyA, hobbyB],
      schedule: {
        timezoneLabel: regionObj.tz,
        activeHoursStart: startHour,
        activeHoursEnd: endHour,
        preferredDays,
        routineSummary,
      },

      defaultContactCategory: DEFAULT_CATEGORY_MAP[category],
      isProfessionalRole,
      preferredTopics: [interestA, hobbyA, industryLabel],
      boundaryNote,
    });
  }

  return profiles;
}

export const NPC_POPULATION: readonly NpcMasterProfile[] = generatePopulation();

const NPC_BY_ID = new Map<string, NpcMasterProfile>(
  NPC_POPULATION.map((profile) => [profile.id, profile])
);

export function getNpcProfileById(npcId: string): NpcMasterProfile | undefined {
  return NPC_BY_ID.get(npcId);
}

export function getNpcCategoryCounts(): Record<NpcCategoryId, number> {
  const counts: Record<NpcCategoryId, number> = {
    employees_workforce: 0,
    business_executives: 0,
    specialists_professionals: 0,
    customers_citizens: 0,
    suppliers_services: 0,
    investors_finance: 0,
    institutional_officials: 0,
    competitors_rivals: 0,
    creators_media: 0,
  };
  for (const npc of NPC_POPULATION) {
    counts[npc.category] += 1;
  }
  return counts;
}

export const NPC_UNIQUE_REGIONS: readonly string[] = Array.from(
  new Set(NPC_POPULATION.map((n) => n.region))
).sort();

export const NPC_UNIQUE_ORGANIZATIONS: readonly string[] = Array.from(
  new Set(NPC_POPULATION.map((n) => n.organization))
).sort();
