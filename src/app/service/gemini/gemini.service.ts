import { Injectable } from '@angular/core';
import { GoogleGenerativeAI } from '@google/generative-ai'; 
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class GeminiService {
  private ai = new GoogleGenerativeAI(environment.geminiApiKey);

  private fileToGenerativePart(file: File): Promise<any> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Data = (reader.result as string).split(',')[1];
        resolve({
          inlineData: { data: base64Data, mimeType: file.type },
        });
      };
      reader.onerror = error => reject(error);
      reader.readAsDataURL(file);
    });
  }

  // Mide el tamaño real de lo que se envía/recibe (para poder reducirlo más adelante)
  private construirMetricas(textoEnviado: string, textoRecibido: string, extra: any = {}) {
    const enc = new TextEncoder();
    return {
      charsEnviados: textoEnviado.length,
      bytesEnviados: enc.encode(textoEnviado).length,
      charsRecibidos: textoRecibido.length,
      bytesRecibidos: enc.encode(textoRecibido).length,
      ...extra
    };
  }

  private logMetricas(etiqueta: string, metricas: any, usageMetadata: any): void {
    const imagen = metricas.charsImagen != null
      ? ` | imagen=${metricas.charsImagen} chars (~${metricas.bytesImagen} bytes)`
      : '';
    console.log(
      `[Gemini:${etiqueta}] enviado=${metricas.charsEnviados} chars (~${metricas.bytesEnviados} bytes)${imagen} | ` +
      `recibido=${metricas.charsRecibidos} chars (~${metricas.bytesRecibidos} bytes) | ` +
      `tokens prompt/salida/total=${usageMetadata?.promptTokenCount ?? '?'}/${usageMetadata?.candidatesTokenCount ?? '?'}/${usageMetadata?.totalTokenCount ?? '?'}`
    );
  }

  private extraerJsonRespuesta(texto: string): any {
    const limpio = String(texto ?? '').replace(/```json|```/gi, '').trim();
    try {
      return JSON.parse(limpio);
    } catch (error) {
      const inicio = limpio.indexOf('{');
      const fin = limpio.lastIndexOf('}');
      if (inicio >= 0 && fin > inicio) {
        return JSON.parse(limpio.slice(inicio, fin + 1));
      }
      throw error;
    }
  }

async procesarCedulaConImagen(imagenFile: File, baseDatosOficial: any): Promise<any> {
  const model = this.ai.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.1
    }
  });
  const imagenData = await this.fileToGenerativePart(imagenFile);

  // Payload compacto: arrays [id, dorsal, nombre] para no repetir claves por jugador
  const rosterCompacto = {
    local: baseDatosOficial.nombreLocal,
    visitante: baseDatosOficial.nombreVisitante,
    rosterLocal: (baseDatosOficial.rosterLocal || []).map((j: any) => [j.id, j.dorsal ?? null, j.nombre]),
    rosterVisitante: (baseDatosOficial.rosterVisitante || []).map((j: any) => [j.id, j.dorsal ?? null, j.nombre])
  };

  const prompt = `
    Eres un sistema automatizado experto para el control de ligas de fútbol. 
    Analiza la imagen de la cédula del partido y compárala con esta Base de Datos Oficial para identificar a los jugadores.
    Cada jugador del roster viene como [id, dorsal, nombre]:
    ${JSON.stringify(rosterCompacto)}

    REGLA CRÍTICA DE DISEÑO DE CÉDULA:
    Identifica visualmente cuál de los dos formatos de cédula se está usando en la imagen y aplica sus reglas:
    
    - FORMATO A (Nombres Impresos): Los nombres e IDs ya vienen impresos en celdas fijas. La asistencia se marca manualmente en el cuadro al lado del ID. 
      * Una palomita ("✓") significa "asistio": true.
      * Un cuadro vacío o con una "X" significa "asistio": false.
      * Si hay filas vacías al final con nombres e información escrita totalmente a mano, son altas manuales. Búscaros en la lista oficial por su nombre o dorsal.
      
    - FORMATO B (Totalmente Manuscrito): Los nombres y dorsales están escritos a mano desde cero en filas vacías.
      * Si el nombre del jugador aparece escrito, significa "asistio": true. Si no aparece, "asistio": false.

    INSTRUCCIONES DE PROCESAMIENTO GENERAL:
    1. Determina la asistencia para cada equipo (${baseDatosOficial.nombreLocal} y ${baseDatosOficial.nombreVisitante}) usando las reglas del formato detectado.
    2. Asigna la asistencia ("asistio": true/false) mapeando los jugadores encontrados con sus respectivos IDs de la lista oficial (rosterLocal y rosterVisitante).
    3. Cuenta los goles anotados por cada jugador según la cuadrícula o sección de goles en la cédula. Relaciona los dorsales anotados en la cuadrícula de goles con los IDs de los jugadores.
    4. Para cada jugador del roster devuelve una entrada usando el "id" EXACTO del roster. Nunca uses el dorsal como "id". Incluye también "dorsal" y "nombre" tal como aparecen en el roster para permitir verificar la coincidencia.
    5. Identifica errores humanos comunes del árbitro: por ejemplo, si en la tabla de goles anotó un número de ID del sistema en lugar de un número de dorsal válido, si anotó un dorsal que no existe en el roster, o marcas confusas. Agrega estos detalles en el arreglo de "discrepancias".

    Devuelve ESTRICTAMENTE un objeto JSON con el siguiente formato, sin texto extra, código markdown o saludos fuera del JSON:
    {
      "discrepanciasLocal": ["Errores específicos del equipo local"],
      "discrepanciasVisitante": ["Errores específicos del equipo visitante"],
      "discrepanciasGenerales": ["Errores del partido en general, si los hay"],
      "jugadoresLocal": [
        { "id": 123, "dorsal": 10, "nombre": "Nombre del jugador", "asistio": true, "goles": 2 }
      ],
      "jugadoresVisitante": [
        { "id": 456, "dorsal": 7, "nombre": "Nombre del jugador", "asistio": false, "goles": 0 }
      ]
    }
  `;

  const result = await model.generateContent([prompt, imagenData]);

  // 1. Limpiar y parsear el JSON de la IA
  const textoRespuesta = result.response.text();
  const datosEstructurados = this.extraerJsonRespuesta(textoRespuesta);

  // 2. Extraer metadatos de tokens y de tamaño
  const metadatosTokens = result.response.usageMetadata;
  const imagenChars = imagenData?.inlineData?.data?.length ?? 0;
  const metricas = this.construirMetricas(prompt, textoRespuesta, {
    charsImagen: imagenChars,
    bytesImagen: Math.round(imagenChars * 3 / 4)
  });
  this.logMetricas('cedula', metricas, metadatosTokens);

  // 3. Juntar todo en un solo objeto para el componente
  return {
    ...datosEstructurados,
    usageMetadata: metadatosTokens,
    metricas
  };
}

  // ==========================================
  // NUEVO MÉTODO: GENERAR NARRATIVA DINÁMICA
  // ==========================================
  async generarNarrativaPartido(
    nombreLiga: string, 
    partidoActual: any, 
    historialEquipos: any, 
    tablaGeneral: any
  ): Promise<any> {
    const model = this.ai.getGenerativeModel({ model: "gemini-2.5-flash" });

    const prompt = `
      Actúa como un cronista deportivo analítico y entusiasta para la liga de fútbol "${nombreLiga}". Tu objetivo es escribir una crónica que aporte valor real, enfocándote en lo que el usuario NO ve en la imagen: la tabla general, las rachas y el momento en que llegan los equipos.

      Usa un lenguaje sencillo, claro y estructura el texto para que sea muy fácil de leer rápido (scannability).

      Te proporcionaré tres fuentes de datos en formato JSON (ya vienen reducidas a lo esencial):
      1. DATOS DEL PARTIDO ACTUAL (incluye "anotadores" con nombre, goles y equipo):
      ${JSON.stringify(partidoActual)}

      2. HISTORIAL RECIENTE DE AMBOS EQUIPOS (cada entrada tiene rival, goles a favor y en contra):
      ${JSON.stringify(historialEquipos)}

      3. POSICIÓN EN LA TABLA GENERAL (solo la zona de cada equipo: posición, equipo y puntos):
      ${JSON.stringify(tablaGeneral)}

      REGLAS DE ESTRUCTURA Y CONTENIDO (SÍGUELAS ESTRICTAMENTE):

      1. ENCABEZADO PERSONALIZADO Y ANOTADORES:
         - TÍTULO ÚNICO: No uses un título genérico. Analiza las rachas de los equipos con este resultado y crea un encabezado llamativo con emojis basado en lo que pasó (Ejemplos: "⚡ ¡EL LÍDER SIGUE IMPARABLE EN LA CANCHA!", "🔥 ¡CORTAN LA RACHA NEGATIVA CON UN TRIUNFO VALIOSO!", "🤝 DUELO MUY PAREJO QUE TERMINA EN EMPATE").
         - Ve directo al grano: No repitas la fecha, jornada, categoría ni el marcador en el texto principal de forma aburrida. 
         - Primer párrafo: menciona de forma directa y resumida quiénes fueron los ANOTADORES del encuentro usando el arreglo "anotadores".
         - Nota de juego: No utilices los términos "local" o "visitante", ya que todos los equipos juegan en la misma sede/estadio. Refiérete a ellos simplemente por su nombre o como "ambos conjuntos".

      2. SECCIÓN DE ANÁLISIS (Usa la línea divisoria ---):
         - Usa el título exactamente así: 📉 ANÁLISIS DE RACHAS Y MOMENTO DE LOS EQUIPOS
         - Para el Primer Equipo: Di en qué lugar de la tabla se encuentra o cuántos puntos tiene usando la tabla. Analiza su racha sumando este último resultado con su historial (ej. "con este resultado hilan X partidos sin ganar/perder", o "cortan una racha de...").
         - Para el Segundo Equipo: Haz el mismo análisis de posición, puntos y racha alcanzada con este juego.

      3. MINI TABLA DE POSICIONES AL MOMENTO (Usa la línea divisoria ---):
         - Usa el título exactamente así: 📊 ASÍ SE MUEVE LA TABLA GENERAL
         - Muestra la zona de la tabla donde están los involucrados usando los datos de "tablaGeneral".
         - Formato visual de la mini tabla (ejemplo):
           • 3° Equipo X — 15 pts
           • **4° [Nombre del Equipo A] — 13 pts** (Resaltado en negritas)
           • 5° Equipo Y — 12 pts
           (Haz lo mismo para el Equipo B si está en una zona separada de la tabla).

      4. CIERRE DEL REPORTE:
         - Incluye siempre estas dos viñetas finales de forma obligatoria al final:
           📢 Aviso Especial: Por favor, revisen que los nombres y los goles anotados estén bien. Si ven algún error, favor de mandar mns a la pagina.
           📋 Nota General: Recuerden registrarse con su nombre completo para no tener complicaciones con sus estadísticas individuales.
      
      5. IDIOMA: Responde siempre en español. No agregues formatos de código como \`\`\` o textos extras fuera de la crónica deportiva.
    `;
    const result = await model.generateContent(prompt);
    const textoRespuesta = result.response.text();
    const metadatosTokens = result.response.usageMetadata;
    const metricas = this.construirMetricas(prompt, textoRespuesta);
    this.logMetricas('narrativa', metricas, metadatosTokens);

    return {
      narrativa: textoRespuesta,
      usageMetadata: metadatosTokens,
      metricas
    };
  }

  // ==========================================
  // NUEVO MÉTODO: PROCESAR ROL DE JUEGOS DESDE IMAGEN
  // ==========================================
  async procesarRolJuegos(imagenFile: File, listaEquiposLogos: any[], informacionAdicional: string = ''): Promise<any> {
    const model = this.ai.getGenerativeModel({ model: "gemini-2.5-flash" });
    const imagenData = await this.fileToGenerativePart(imagenFile);

  // Payload compacto: [id_equipo, nombreEquipo, categoria, id_categoria]. El logo se resuelve en el cliente.
  const catalogoCompacto = (listaEquiposLogos || []).map((e: any) => [
    e.id_equipo,
    e.nombreEquipo,
    e.categoria,
    e.id_categoria
  ]);

  const infoExtra = String(informacionAdicional ?? '').trim();
  const bloqueInfoExtra = infoExtra
    ? `
      INFORMACIÓN ADICIONAL DEL USUARIO (COMPLEMENTO):
      ${infoExtra}

      Úsala únicamente para desambiguar datos leídos en la imagen (nombres manuscritos, día, cancha u horario).
      No reemplaza ni contradice la lista oficial; NUNCA inventes "id_equipo" ni "id_categoria".
      Si la información adicional entra en conflicto con la imagen o el catálogo oficial, prioriza el catálogo oficial.
    `
    : '';

  const prompt = `
      Eres un asistente experto en digitalización de datos para ligas de fútbol. 
      Tu tarea es leer una imagen manuscrita con el rol de juegos de la semana (dividido por días, canchas y horarios) y generar un JSON limpio y estructurado.

      Para garantizar la precisión de los datos, DEBES mapear y validar cada equipo que encuentres en la imagen usando la siguiente lista de referencia oficial. Cada equipo viene como [id_equipo, nombreEquipo, categoria, id_categoria]:
      ${JSON.stringify(catalogoCompacto)}
      ${bloqueInfoExtra}

      REGLAS DE PROCESAMIENTO Y MAPEADO:
      1. ANALIZAR ESTRUCTURA VIRTUAL: Identifica los días (Lunes, Martes, Miércoles, Jueves, Viernes, etc.), las canchas (Cancha 1, Cancha 2) y los horarios de cada partido.
      2. MAPEO DE EQUIPOS: Busca los nombres manuscritos en la lista oficial. Reemplázalos por el nombre exacto y OBLIGATORIAMENTE incluye su "id_equipo" como "localId" o "visitanteId".
      3. CATEGORÍA_ID: Usa el cuarto valor (id_categoria) del equipo local como "categoria_id". NUNCA inventes este valor; si el equipo no está en la lista, deja "categoria_id" como null.
      4. TRADUCCIÓN DE CATEGORÍAS: Convierte la categoría leída de la imagen al formato simplificado del cliente:
         - "sub 16", "sub 19", "libre" , "mixto", "femenil".

      ESTRUCTURA DEL JSON REQUERIDA (INCLUYENDO IDs):
      Devuelve ESTRICTAMENTE un objeto JSON con la subdivisión por Día -> Cancha. No incluyas texto explicativo ni formato markdown (\`\`\`json):

      {
        "Lunes": {
          "Cancha 1": [
            {
              "categoria": "sub 16",
              "categoria_id": "id_categoria del equipo local (cuarto valor del catálogo)",
              "local": "NombreExacto",
              "localId": "id_del_equipo_aqui",
              "visitante": "NombreExacto",
              "visitanteId": "id_del_equipo_aqui",
              "horario": "7:20pm"
            }
          ],
          "Cancha 2": []
        }
      }

      Asegúrate de procesar todos los datos visibles en la imagen de manera rigurosa.
    `;

    const result = await model.generateContent([prompt, imagenData]);
    const textoRespuesta = result.response.text();

    const metricas = this.construirMetricas(prompt, textoRespuesta);
    if (imagenData?.inlineData?.data) {
      metricas.charsImagen = imagenData.inlineData.data.length;
      metricas.bytesImagen = Math.round(metricas.charsImagen * 3 / 4);
    }
    this.logMetricas('rol', metricas, result.response.usageMetadata);

    return this.extraerJsonRespuesta(textoRespuesta);
  }
}
