import firmaVictor from '../assets/firmas/firma-victor-lopez.png';
import firmaLeo from '../assets/firmas/firma-leonardo-marin.png';
import firmaCamilo from '../assets/firmas/firma-camilo-ramirez.png';
import firmaCristian from '../assets/firmas/firma-cristian-hurtado.png';
import firmaAna from '../assets/firmas/firma-ana-varon.png';
import firmaTatiana from '../assets/firmas/firma-tatiana-salazar.png';
import firmaMariaJose from '../assets/firmas/firma-maria-jose-toro.png';

export interface Engineer {
  name: string;
  cargo: string;
  pattern: string;
  firma: string;
  email: string;
}

export const ENGINEERS: Engineer[] = [
  { 
    name: 'VICTOR LOPEZ', 
    cargo: 'INGENIERO BIOMÉDICO', 
    pattern: 'victor', 
    firma: firmaVictor, 
    email: 'victor.lopez.ing@gmail.com' 
  },
  { 
    name: 'LEONARDO GRAJALES', 
    cargo: 'INGENIERO BIOMÉDICO', 
    pattern: 'leograjales', 
    firma: firmaLeo, 
    email: 'leograjales14@gmail.com' 
  },
  { 
    name: 'CAMILO RAMIREZ', 
    cargo: 'INGENIERO BIOMÉDICO', 
    pattern: 'kmiloramirez', 
    firma: firmaCamilo, 
    email: 'j.kmiloramirez@hotmail.com' 
  },
  { 
    name: 'CRISTIAN HURTADO', 
    cargo: 'INGENIERO BIOMÉDICO', 
    pattern: 'cristiand.hurtado', 
    firma: firmaCristian, 
    email: 'ingcristiand.hurtado@gmail.com' 
  },
  { 
    name: 'ANA VARON', 
    cargo: 'INGENIERA BIOMÉDICA', 
    pattern: 'ana.varon', 
    firma: firmaAna, 
    email: 'ana.varon515@gmail.com' 
  },
  { 
    name: 'TATIANA SALAZAR', 
    cargo: 'INGENIERA BIOMÉDICA', 
    pattern: 'tsalazar', 
    firma: firmaTatiana, 
    email: 'tsalazarnaranjo@gmail.com' 
  },
  { 
    name: 'MARIA JOSE TORO', 
    cargo: 'INGENIERA BIOMÉDICA', 
    pattern: 'maria.toro', 
    firma: firmaMariaJose, 
    email: 'maria.torol429@gmail.com' 
  },
  { 
    name: 'DAVID OSPINA', 
    cargo: 'INGENIERO BIOMÉDICO', 
    pattern: 'david', 
    firma: '', 
    email: '' 
  }
];

export function findEngineerByEmail(email: string): Engineer | undefined {
  if (!email) return undefined;
  const cleanEmail = email.toLowerCase().trim();
  
  // Try exact match first
  let eng = ENGINEERS.find(e => e.email.toLowerCase() === cleanEmail);
  if (eng) return eng;
  
  // Try match by pattern directly
  eng = ENGINEERS.find(e => e.pattern.toLowerCase() === cleanEmail);
  if (eng) return eng;

  // Fallback to pattern matching on the email prefix
  const prefix = cleanEmail.split('@')[0];
  return ENGINEERS.find(e => prefix.includes(e.pattern.toLowerCase()) || e.pattern.toLowerCase().includes(prefix));
}

export function findEngineerByName(name: string): Engineer | undefined {
  if (!name) return undefined;
  const clean = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  return ENGINEERS.find(e => {
    const engClean = e.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    return engClean === clean || engClean.includes(clean) || clean.includes(engClean);
  });
}

export function getEngineerSignature(emailOrName: string): { firma: string; name: string; cargo: string } {
  let eng = findEngineerByEmail(emailOrName) || findEngineerByName(emailOrName);
  
  if (eng) {
    return {
      firma: eng.firma,
      name: eng.name,
      cargo: eng.cargo
    };
  }
  
  // Default fallback if not found
  return {
    firma: '',
    name: emailOrName.split('@')[0].toUpperCase(),
    cargo: 'INGENIERO BIOMÉDICO'
  };
}
