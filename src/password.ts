// Símbolos reconhecidos pela política do Firebase Authentication.
const specialCharacters = "^$*.[]{}()?\"!@#%&/\\,><':;|_~`-"

export function passwordRequirements(password: string) {
  return [
    { label: '6 ou mais caracteres', met: password.length >= 6 },
    { label: '1 letra maiúscula', met: /[A-Z]/.test(password) },
    { label: '1 letra minúscula', met: /[a-z]/.test(password) },
    { label: '1 símbolo (!, @, #)', met: [...password].some(char => specialCharacters.includes(char)) },
  ]
}
