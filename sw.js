const CACHE_NAME = "eunacom-fichas-v2-b4516087";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./bolsillo.js",
  "./manifest.webmanifest",
  "./icon-180.png",
  "./icon-512.png",
  "./data/sheets.json",
  "./data/cases.json",
  "./data/flashcards.json",
  "./data/search.json",
  "./Resfrio%20comun.html",
  "./Faringoamigdalitis%20aguda.html",
  "./Otitis%20media.html",
  "./Sinusitis%20aguda.html",
  "./Laringitis%20aguda%20obstructiva.html",
  "./Sindrome%20bronquial%20obstructivo.html",
  "./Rinitis%20alergica.html",
  "./Exantemas%20virales.html",
  "./Escarlatina.html",
  "./Mononucleosis%20infecciosa.html",
  "./Adenitis%20cervical.html",
  "./Infecciones%20de%20piel%20y%20partes%20blandas.html",
  "./Diarrea%20aguda%20y%20en%20vias%20de%20prolongacion.html",
  "./Reflujo%20gastroesofagico%20y%20vomitos%20del%20lactante.html",
  "./Constipacion.html",
  "./Desnutricion.html",
  "./Anemia%20ferropriva.html",
  "./Dermatitis%20atopica.html",
  "./Dermatitis%20del%20panal%20y%20de%20contacto.html",
  "./Infecciones%20micoticas%20de%20piel%20y%20fanereos.html",
  "./Ectoparasitosis.html",
  "./Candidiasis%20urogenital.html",
  "./Alergias.html",
  "./Enuresis.html",
  "./Sinequias%20vulvares.html",
  "./Epistaxis.html",
  "./Lactancia%20materna.html",
  "./Alimentacion%20normal.html",
  "./Diagnostico%20nutricional.html",
  "./Desarrollo%20psicomotor.html",
  "./Inmunizaciones%20Chile%20PNI%20y%20extra%20PNI.html",
  "./Salud%20oral.html",
  "./Supervision%20de%20salud%20del%20lactante.html",
  "./Supervision%20de%20salud%20del%20preescolar.html",
  "./Supervision%20de%20salud%20del%20escolar.html",
  "./Supervision%20de%20salud%20del%20adolescente.html",
  "./Antropometria%20en%20la%20edad%20pediatrica.html",
  "./Mantencion%20GyO%20Trampas%20EUNACOM.html",
  "./Asma%20bronquial.html",
  "./Bronquiolitis.html",
  "./Neumonia%20y%20complicaciones.html",
  "./Coqueluche.html",
  "./Sindrome%20febril%20agudo%20sin%20foco.html",
  "./Meningitis%20bacteriana.html",
  "./Hepatitis%20viral.html",
  "./Deshidratacion.html",
  "./Sindrome%20disenterico.html",
  "./Infecciones%20por%20Salmonella.html",
  "./Enteroparasitosis.html",
  "./Trastornos%20hidroelectroliticos.html",
  "./Equilibrio%20acido%20base.html",
  "./Sindrome%20febril%20prolongado.html",
  "./Crisis%20bronquial%20obstructiva.html",
  "./Obstruccion%20via%20aerea%20superior.html",
  "./Paro%20cardiorrespiratorio.html",
  "./Insuficiencia%20cardiaca%20y%20edema%20pulmonar.html",
  "./Emergencia%20hipertensiva.html",
  "./Quemaduras.html",
  "./Shock.html",
  "./Insuficiencia%20respiratoria%20aguda.html",
  "./Politraumatismo.html",
  "./Traumatismo%20encefalo%20craneano.html",
  "./Intoxicaciones.html",
  "./Sindrome%20convulsivo.html",
  "./Compromiso%20de%20conciencia.html",
  "./Hipertension%20endocraneana.html",
  "./Muerte%20subita%20y%20BRUE.html",
  "./Meningococcemia.html",
  "./Meningoencefalitis.html",
  "./Celulitis%20periorbitaria.html",
  "./Infecciones%20osteoarticulares.html",
  "./Neutropenia%20febril.html",
  "./Sindrome%20nefritico.html",
  "./Sindrome%20nefrotico.html",
  "./Sindrome%20hemolitico%20uremico.html",
  "./Insuficiencia%20renal%20aguda.html",
  "./Insuficiencia%20renal%20cronica.html",
  "./Sindrome%20edematoso.html",
  "./Abdomen%20agudo.html",
  "./Obstruccion%20intestinal.html",
  "./Hemorragia%20digestiva.html",
  "./Insuficiencia%20hepatica%20aguda.html",
  "./Hepatomegalia.html",
  "./Sindrome%20de%20malabsorcion.html",
  "./Diabetes%20y%20cetoacidosis%20diabetica.html",
  "./Cardiopatias%20congenitas%20frecuentes.html",
  "./Insuficiencia%20cardiaca%20pediatrica.html",
  "./Sincope%20pediatrico.html",
  "./Sindrome%20purpurico.html",
  "./Aspiracion%20de%20cuerpo%20extrano.html",
  "./Maltrato%20infantil.html",
  "./Vasculitis%20Kawasaki%20y%20PSH.html",
  "./Mesenquimopatias%20AIJ%20y%20LES.html",
  "./Inmunodeficiencias%20primarias.html",
  "./Infeccion%20por%20VIH%20en%20pediatria.html",
  "./Leucemias%20pediatricas.html",
  "./Linfomas%20pediatricos.html",
  "./Tumores%20solidos%20pediatricos.html",
  "./Tumores%20del%20SNC%20pediatricos.html",
  "./Trastornos%20de%20la%20coagulacion.html",
  "./Fibrosis%20quistica.html",
  "./Enfermedad%20pulmonar%20cronica.html",
  "./Arritmias%20pediatricas.html",
  "./Endocarditis%20infecciosa%20pediatrica.html",
  "./Ideacion%20suicida%20en%20pediatria.html",
  "./Oxigenoterapia%20pediatrica.html",
  "./Maniobra%20de%20Heimlich%20pediatrica.html",
  "./Puncion%20lumbar%20pediatrica.html",
  "./Puncion%20pleural%20pediatrica.html",
  "./Puncion%20venosa%20pediatrica.html",
  "./Osteoclisis%20pediatrica.html",
  "./Puncion%20suprapubica%20pediatrica.html",
  "./Proctoclisis%20pediatrica.html",
  "./Procedimiento%20RCP%20pediatrica%20PALS.html",
  "./Atencion%20inmediata%20del%20RN.html",
  "./Cuidados%20del%20RN%20en%20Puerperio.html",
  "./Reanimacion%20neonatal%20NRP%202025.html",
  "./Termorregulacion%20neonatal.html",
  "./Poliglobulia%20neonatal.html",
  "./Hipoglicemia%20neonatal.html",
  "./Hijo%20de%20madre%20diabetica.html",
  "./Hiperbilirrubinemia.html",
  "./Prematuro%20tardio.html",
  "./Taquipnea%20transitoria%20del%20RN.html",
  "./Enfermedad%20de%20membrana%20hialina.html",
  "./Sindrome%20aspirativo%20meconial.html",
  "./Bronconeumonia%20neonatal.html",
  "./Asfixia%20perinatal.html",
  "./Encefalopatia%20hipoxico%20isquemica.html",
  "./Sepsis%20neonatal.html",
  "./Apneas%20del%20recien%20nacido.html",
  "./Recien%20nacido%20PEG%20y%20GEG.html",
  "./Prematurez%20extrema.html",
  "./Hipocalcemia%20neonatal.html",
  "./Hipoalimentacion%20neonatal.html",
  "./Cardiopatias%20congenitas%20neonatales.html",
  "./Trisomia%2021.html",
  "./Infecciones%20congenitas%20TORCH.html",
  "./Convulsiones%20neonatales.html",
  "./Enterocolitis%20necrotizante.html",
  "./Estridor%20congenito.html",
  "./Malformaciones%20congenitas%20frecuentes.html",
  "./Mantencion%20Neurologia%20Urgente%20EUNACOM.html",
  "./Mantencion%20Psiquiatria%20Trampas%20EUNACOM.html",
  "./Mantencion%20Salud%20Publica%20y%20Ley%2021746.html"
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first con respaldo inmediato en caché (ignoreSearch para soportar deep-links offline)
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then(resp => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return resp;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true })
          .then(hit => hit || caches.match('./index.html'))
      )
  );
});
