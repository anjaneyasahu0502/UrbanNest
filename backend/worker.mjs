import { DurableObject } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';

export class UrbanNestApp extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.expressHandlerPromise = undefined;
    }

    async fetch(request) {
        if (!this.expressHandlerPromise) {
            for (const [name, value] of Object.entries(this.env)) {
                if (typeof value === 'string') {
                    process.env[name] = value;
                }
            }
            this.expressHandlerPromise = import('./app.js').then(({ default: app }) => {
                app.listen(3000);
                return httpServerHandler({ port: 3000 });
            });
        }

        const expressHandler = await this.expressHandlerPromise;
        return expressHandler.fetch(request, this.env, this.ctx);
    }
}

export default {
    async fetch(request, env, ctx) {
        const { pathname } = new URL(request.url);
        const isStaticAsset = /^\/(?:css|js|uploads)\//.test(pathname) || pathname === '/favicon.svg';
        if (isStaticAsset) {
            const assetResponse = await env.ASSETS.fetch(request);
            if (assetResponse.status !== 404) {
                const headers = new Headers(assetResponse.headers);
                if (assetResponse.ok) {
                    headers.set('Cache-Control', 'public, max-age=0, s-maxage=3600');
                }
                return new Response(assetResponse.body, {
                    status: assetResponse.status,
                    statusText: assetResponse.statusText,
                    headers,
                });
            }
        }

        const id = env.URBANNEST_APP.idFromName('urbannest');
        return env.URBANNEST_APP.get(id).fetch(request);
    },
};
