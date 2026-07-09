# local-stream

local-stream is a lightweight Node.js HTTP server that makes files and folders on a local machine available through a web browser or other HTTP client. It is designed for quickly sharing content from a chosen directory without requiring a full web server, cloud service, or complex setup.

## Overview

The server starts an HTTP listener on a configurable port and host, then serves content from a configurable root directory. When you visit a URL in your browser, it resolves the requested path against that root folder and returns either the file contents, a directory listing, or an error response.

## What the server does

- Starts an HTTP server on a configurable port (default: 8080) and host (default: 0.0.0.0).
- Serves files and folders from a chosen root directory, which defaults to the current user’s home folder.
- Automatically generates a simple HTML directory listing when a folder is requested and no index page is present.
- Prioritizes an index.html file inside a folder and serves it when available.
- Returns the correct MIME type for common file formats such as HTML, CSS, JavaScript, images, audio, video, JSON, PDF, and ZIP files.
- Supports HEAD requests and byte-range requests for partial downloads and media streaming.
- Allows a file to be forced into download mode by adding a download query parameter to the URL.
- Enforces a basic safety check so requests cannot escape the configured root directory.

## Features

- Browser-based file browsing from another device on the same network
- Simple media preview and streaming support
- Downloadable files with optional forced download behavior
- Lightweight and dependency-free setup
- Useful for local development, file sharing, and quick access to personal folders

## Running the server

From the project directory, run:

```bash
node server.js
```

The server will print the local URL and any detected network-accessible URLs so you can open them from other devices.

## Configuration

The server uses the following environment variables:

- PORT: The port to listen on (default: 8080)
- HOST: The host interface to bind to (default: 0.0.0.0)
- ROOT: The directory to expose (default: the user’s home folder)
- CACHE_MAX_AGE: Cache-Control max-age value in seconds (default: 0)

Example:

```bash
PORT=3000 ROOT="C:/Users/grant/Documents" node server.js
```

## Usage examples

- Open http://localhost:8080/ to browse the root folder.
- Open a specific file path to view or download it.
- Append ?download=1 to force a file to download instead of opening inline.
- Use range requests for streaming media files.

## Notes

This project is intentionally simple. It provides a practical way to expose local files over HTTP without the overhead of a larger web server framework.
