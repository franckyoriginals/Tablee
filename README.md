# Tablée

Jeux de cartes entre amis, en ligne, chacun sur son téléphone : Tire 7, Tire 7 : Vengeance, Six Bœufs, Boum Minou, Piment, Poisson Menteur, Mots Secrets, Mots Secrets Duo et Bataille navale. Et une course de pickups en 3D, Virage Soleil, jusqu'à 4 en direct.

N'importe qui crée une table et envoie le lien. La partie vit sur le serveur : elle continue même si celui qui l'a créée s'en va.

- `public/` : la page et les règles des jeux
- `public/course.html` : la course 3D (ouverte par la page dans un cadre ; seule, elle se joue contre des rivaux automatiques)
- `src/worker.js` : le serveur (Cloudflare Workers, un Durable Object par table)
- `npm run dev` pour essayer en local, `npm run deploy` pour publier
