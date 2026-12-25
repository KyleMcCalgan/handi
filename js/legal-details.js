// The details in the privacy notice and the terms that only the owner of the app can supply.
//
// DRAFT: the text in js/legal.js describes what the code does, but nobody with legal training has read it.
// Have it reviewed before relying on it, and fill in the details below. Anything left empty is left out of the
// pages, which read sensibly without it. Nothing here may be a guess.

/** The app's name in the legal pages. */
export const APP_NAME = 'Handi';

/** The date shown at the top of both pages. Change it whenever their text changes. */
export const UPDATED = '25 December 2026';

export const OWNER = {
  legalName: '', // the person or company responsible for the app
  address: '', // a postal or street address
  contact: '', // where people send questions and requests about their information: an email address
  informationOfficer: '', // under POPIA, if it is somebody other than legalName
  dataLocation: 'in Johannesburg, South Africa', // where the Firestore database is, from the Firebase console, e.g. "in Belgium"
  minimumAge: 0, // the youngest somebody may be to have an account; 0: any age, with a parent's agreement under 18
  governingLaw: 'South Africa', // whose law applies to the terms, e.g. "South Africa"
};
