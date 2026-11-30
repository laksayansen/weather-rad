/* =========================================================
   cities.js
   The 19 cities on the dial, ordered west to east.

   Each city's FM frequency is worked out from its longitude,
   so going around the ring is like travelling around the world.

   Each city also has its own typeface, picked for something
   that city is known for (see `font.why`).

   To add a photo: save it as assets/cities/<slug>.jpg
   and write who took it in `credit`.
   ========================================================= */

const CITIES = [
  {
    name: 'Vancouver', country: 'Canada', code: 'CA',
    lat: 49.2827, lon: -123.1207, tz: 'America/Vancouver', slug: 'vancouver', credit: 'Photo by Aditya Chinchure on Unsplash',
    font: { family: 'Tilt Neon', weight: 400, why: 'storefront-sign lettering, for the city’s famous mid-century neon signs' }
  },
  {
    name: 'Mexico City', country: 'Mexico', code: 'MX',
    lat: 19.4326, lon: -99.1332, tz: 'America/Mexico_City', slug: 'mexico-city', credit: 'Photo by Carlos Aguilar on Unsplash',
    font: { family: 'Monoton', weight: 400, why: 'parallel-line strokes that echo the op-art lettering of the 1968 Mexico City Olympics' }
  },
  {
    name: 'Toronto', country: 'Canada', code: 'CA',
    lat: 43.6532, lon: -79.3832, tz: 'America/Toronto', slug: 'toronto', credit: 'Photo by Maarten van den Heuvel on Unsplash',
    font: { family: 'Jost', weight: 500, why: 'a clean geometric sans in the spirit of Toronto’s mid-century modernism' }
  },
  {
    name: 'New York', country: 'United States', code: 'US',
    lat: 40.7128, lon: -74.0060, tz: 'America/New_York', slug: 'new-york', credit: 'Photo by Jermaine Ee on Unsplash',
    font: { family: 'Limelight', weight: 400, why: 'Art Deco, like the Chrysler Building and old Broadway theatres' }
  },
  {
    name: 'Buenos Aires', country: 'Argentina', code: 'AR',
    lat: -34.6037, lon: -58.3816, tz: 'America/Argentina/Buenos_Aires', slug: 'buenos-aires', credit: 'Photo by Nestor Barbitta on Unsplash',
    font: { family: 'Montserrat', weight: 700, why: 'inspired by old posters and signs in the city’s Montserrat neighbourhood' }
  },
  {
    name: 'São Paulo', country: 'Brazil', code: 'BR',
    lat: -23.5505, lon: -46.6333, tz: 'America/Sao_Paulo', slug: 'sao-paulo', credit: 'Photo by SnapSaga on Unsplash',
    font: { family: 'League Spartan', weight: 800, transform: 'lowercase', spacing: '-0.03em',
            why: 'heavy lowercase geometric type, a nod to the concrete poetry movement that began in São Paulo' }
  },
  {
    name: 'London', country: 'United Kingdom', code: 'GB',
    lat: 51.5074, lon: -0.1278, tz: 'Europe/London', slug: 'london', credit: 'Photo by Marcin Nowak on Unsplash',
    font: { family: 'Libre Caslon Display', weight: 400, why: 'a revival of Caslon, the typeface William Caslon cut in London in the 1700s' }
  },
  {
    name: 'Paris', country: 'France', code: 'FR',
    lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris', slug: 'paris', credit: 'Photo by Anthony DELANOIX on Unsplash',
    font: { family: 'GFS Didot', weight: 400, why: 'based on the work of Firmin Didot, the Paris typecutter behind the look of French fashion magazines' }
  },
  {
    name: 'Lagos', country: 'Nigeria', code: 'NG',
    lat: 6.5244, lon: 3.3792, tz: 'Africa/Lagos', slug: 'lagos', credit: 'Photo by Nupo Deyon Daniel on Unsplash',
    font: { family: 'Bungee', weight: 400, why: 'bold sign-painter lettering, for Lagos’s hand-painted shop signs and danfo buses' }
  },
  {
    name: 'Cape Town', country: 'South Africa', code: 'ZA',
    lat: -33.9249, lon: 18.4241, tz: 'Africa/Johannesburg', slug: 'cape-town', credit: 'Photo by xandro Vandewalle on Unsplash',
    font: { family: 'Fredoka', weight: 600, why: 'round and cheerful, like the painted houses of Bo-Kaap' }
  },
  {
    name: 'Cairo', country: 'Egypt', code: 'EG',
    lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo', slug: 'cairo', credit: 'Photo by Omar Elsharawy on Unsplash',
    font: { family: 'Cairo', weight: 600, why: 'an Arabic and Latin typeface named after the city, based on Kufi calligraphy' }
  },
  {
    name: 'Moscow', country: 'Russia', code: 'RU',
    lat: 55.7558, lon: 37.6173, tz: 'Europe/Moscow', slug: 'moscow', credit: 'Photo by Michael Parulava on Unsplash',
    font: { family: 'Anton', weight: 400, transform: 'uppercase', spacing: '0.01em',
            why: 'heavy condensed capitals, like Soviet constructivist posters' }
  },
  {
    name: 'Dubai', country: 'United Arab Emirates', code: 'AE',
    lat: 25.2048, lon: 55.2708, tz: 'Asia/Dubai', slug: 'dubai', credit: 'Photo by Christoph Schulz on Unsplash',
    font: { family: 'El Messiri', weight: 600, why: 'Latin letters paired with a brush-drawn Arabic design' }
  },
  {
    name: 'Mumbai', country: 'India', code: 'IN',
    lat: 19.0760, lon: 72.8777, tz: 'Asia/Kolkata', slug: 'mumbai', credit: 'Photo by Uday Sankar Yerramilli on Unsplash',
    font: { family: 'Shrikhand', weight: 400, why: 'a loud Indian display face, like a Bollywood poster' }
  },
  {
    name: 'Bangkok', country: 'Thailand', code: 'TH',
    lat: 13.7563, lon: 100.5018, tz: 'Asia/Bangkok', slug: 'bangkok', credit: 'Photo by Kamil Pietrzak on Unsplash',
    font: { family: 'Kanit', weight: 600, why: 'a Thai and Latin typeface; “kanit” means mathematics in Thai' }
  },
  {
    name: 'Jakarta', country: 'Indonesia', code: 'ID',
    lat: -6.2088, lon: 106.8456, tz: 'Asia/Jakarta', slug: 'jakarta', credit: 'Photo by Sulthan Auliya on Unsplash',
    font: { family: 'Plus Jakarta Sans', weight: 700, why: 'made for the city’s own +Jakarta identity in 2020' }
  },
  {
    name: 'Seoul', country: 'South Korea', code: 'KR',
    lat: 37.5665, lon: 126.9780, tz: 'Asia/Seoul', slug: 'seoul', credit: 'Photo by Stéphan Valentin on Unsplash',
    font: { family: 'Do Hyeon', weight: 400, why: 'a Korean and Latin display face with the feel of Seoul’s shop signs' }
  },
  {
    name: 'Tokyo', country: 'Japan', code: 'JP',
    lat: 35.6762, lon: 139.6503, tz: 'Asia/Tokyo', slug: 'tokyo', credit: 'Photo by Louie Martinez on Unsplash',
    font: { family: 'Dela Gothic One', weight: 400, why: 'a very thick Japanese gothic made for posters, like Shibuya’s billboards' }
  },
  {
    name: 'Sydney', country: 'Australia', code: 'AU',
    lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney', slug: 'sydney', credit: 'Photo by Caleb on Unsplash',
    font: { family: 'Pacifico', weight: 400, leading: 1.3, why: 'a surf-culture brush script, for Bondi and the beaches' }
  }
];

/* Longitude -180..180 maps onto the FM band 87.5..107.5 in 0.1 steps. */
function frequencyFor(lon) {
  const step = Math.round(((lon + 180) / 360) * 200);
  return 87.5 + step * 0.1;
}

/* Add the frequency and image path to every city. */
for (const city of CITIES) {
  city.freq = frequencyFor(city.lon);
  city.image = `assets/cities/${city.slug}.jpg`;
}
