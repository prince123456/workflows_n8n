# Dworld Technology — Website

Company website for **Dworld Technology**, an AI engineering studio offering workflow design, RAG systems, model training, LLM fine-tuning, WhatsApp Business API automation, AI websites / vibe coding and contract development.

## Features
- Scroll-driven 3D "AI engine" that assembles one service module at a time (Three.js + GSAP ScrollTrigger)
- Animated example-project pipelines for each service
- Contact section with email cards and an enquiry form
- Responsive layout, reduced-motion support and a no-WebGL fallback

## Files
| File | Purpose |
|------|---------|
| `index.html` | The whole site: markup, styles and scripts |
| `logo-dark.png` | Full logo for dark backgrounds |
| `mark-dark.png` | Logo mark (header, loader, favicon) |

No build step is needed. Libraries load from public CDNs (jsDelivr, cdnjs).

## Hosting (Nginx)
```bash
sudo mkdir -p /var/www/dworld
sudo cp index.html logo-dark.png mark-dark.png /var/www/dworld/
```
Point an Nginx `server` block at `/var/www/dworld` with `index index.html;`, then add HTTPS with `certbot --nginx -d dworld.store -d www.dworld.store`.

## Contact
- info@dworld.store
- support@dworld.store
- https://www.linkedin.com/company/dworld93/
