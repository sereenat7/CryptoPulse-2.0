// Import all bank logos
import axisBankLogo from '../assets/256px-Axis_Bank_logo.svg.png';
import bobaroda from '../assets/256px-Bank_of_Baroda_Logo_since_Dec_19.png';
import bankofIndia from '../assets/bank-of-india.png';
import bomaharashtra from '../assets/256px-Bank_of_Maharashtra_logo.svg.png';
import canara from '../assets/256px-Canara_Bank_Logo.svg.png';
import centralBankIndia from '../assets/central-bank -of-india.png';
import federal from '../assets/256px-Federal_bank_India.svg.png';
import hdfc from '../assets/256px-HDFC-Bank-Logo.svg.png';
import icici from '../assets/256px-ICICI_Bank_Logo.svg.png';
import idbi from '../assets/idbi-bank.png';
import idfc from '../assets/IDFC_First_Bank_logo.jpg';
import indianBank from '../assets/256px-Indian-Bank-logo.jpg';
import indianOverseas from '../assets/256px-Indian_Overseas_Bank_Logo.svg.png';
import indusind from '../assets/256px-IndusInd_Bank_SVG_Logo.svg.png';
import kotak from '../assets/kotak-mahindra.png';
import pnb from '../assets/128px-Punjab_National_Bank.svg.png';
import psbIndia from '../assets/256px-Punjab_&_Sind_Bank.svg.png';
import rbl from '../assets/RBL_Bank_Logo.jpg';
import sbi from '../assets/256px-SBI-logo.svg.png';
import uco from '../assets/UCO-Bank_logo.jpg';
import unionBank from '../assets/256px-Union_Bank_of_India_Logo.svg.png';
import yesBank from '../assets/256px-Yes_Bank_SVG_Logo.svg.png';

/**
 * Bank name to logo image mapping
 * Maps various bank name formats to their imported logo files
 */
const bankLogoMap = {
  // Normalize bank names to their imported logo modules
  'axis bank': axisBankLogo,
  'bank of baroda': bobaroda,
  'bank of india': bankofIndia,
  'bank of maharashtra': bomaharashtra,
  'canara bank': canara,
  'central bank of india': centralBankIndia,
  'federal bank': federal,
  'hdfc bank': hdfc,
  'hdfc': hdfc,
  'icici bank': icici,
  'icici': icici,
  'idbi bank': idbi,
  'idfc bank': idfc,
  'idfc': idfc,
  'idfc first bank': idfc,
  'indian bank': indianBank,
  'indian overseas bank': indianOverseas,
  'indusind bank': indusind,
  'kotak mahindra bank': kotak,
  'kotak mahindra': kotak,
  'kotak': kotak,
  'punjab national bank': pnb,
  'pnb': pnb,
  'punjab & sind bank': psbIndia,
  'rbl bank': rbl,
  'rbl': rbl,
  'sbi': sbi,
  'state bank of india': sbi,
  'uco bank': uco,
  'union bank of india': unionBank,
  'union bank': unionBank,
  'yes bank': yesBank,
};

/**
 * Get the logo image path for a bank
 * @param {string} bankName - The bank name
 * @returns {string|null} - The imported image path or null if not found
 */
export function getBankLogoPath(bankName) {
  if (!bankName) return null;
  const normalized = bankName.toLowerCase().trim();
  return bankLogoMap[normalized] || null;
}
