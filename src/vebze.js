class VebzeError extends Error {
  constructor(message, statusCode, response) {
    super(message);
    this.name = 'VebzeError';
    this.statusCode = statusCode;
    this.response = response;
  }
}

class Vebze {
  static DEFAULT_BASE_URL = "https://api.yourdomain.com/api/v1";

  constructor(apiKey, baseUrl = Vebze.DEFAULT_BASE_URL, timeout = 30000) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.timeout = timeout;
  }

  async snapshot(image) {
    const url = `${this.baseUrl}/snapshot`;
    const headers = {
      "Authorization": `Bearer ${this.apiKey}`
    };

    let body;

    // Check if image is base64 data url
    if (typeof image === 'string' && image.startsWith('data:')) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({ image });
    } 
    // Check if image is FormData or Blob/File (Browser environment)
    else if (typeof window !== 'undefined' && (image instanceof Blob || image instanceof File || image instanceof FormData)) {
      if (image instanceof FormData) {
        body = image;
      } else {
        body = new FormData();
        body.append("image", image);
      }
    } 
    // Check if image is Buffer (Node.js environment)
    else if (typeof process !== 'undefined' && image instanceof Buffer) {
      // In Node.js environment, we assume the user provides a FormData object built with form-data
      // Or they can just pass the base64 string.
      // If it's a raw Buffer, we convert it to base64.
      const b64 = image.toString('base64');
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({ image: `data:image/jpeg;base64,${b64}` });
    }
    else {
      throw new Error("Unsupported image format. Please provide a base64 string, File, Blob, FormData, or Buffer.");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      return this._handle(resp);
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        throw new VebzeError("Request timed out", 408, null);
      }
      throw err;
    }
  }

  async balance() {
    const url = `${this.baseUrl}/balance`;
    return this._get(url);
  }

  async history(limit = 100) {
    const url = `${this.baseUrl}/history?limit=${limit}`;
    return this._get(url);
  }

  async _get(url) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          "Authorization": `Bearer ${this.apiKey}`,
          "Accept": "application/json"
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      return this._handle(resp);
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        throw new VebzeError("Request timed out", 408, null);
      }
      throw err;
    }
  }

  async _handle(resp) {
    const isJson = resp.headers.get("content-type")?.includes("application/json");
    let body;
    
    if (isJson) {
      body = await resp.json();
    } else {
      const text = await resp.text();
      body = { detail: text };
    }

    if (!resp.ok) {
      const message = body.detail || body.message || `HTTP ${resp.status}`;
      throw new VebzeError(message, resp.status, body);
    }

    return body;
  }
}

// Export for Node and ES Modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Vebze, VebzeError };
} else if (typeof window !== 'undefined') {
  window.Vebze = Vebze;
}
