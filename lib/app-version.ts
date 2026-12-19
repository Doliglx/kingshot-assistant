// Version de l'application, lue dans package.json (affichée dans les réglages).

import pkg from "@/package.json"

export const APP_VERSION: string = pkg.version
