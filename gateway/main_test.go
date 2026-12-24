package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const local = "http://127.0.0.1:32142"

func runRequest(g *gateway, method, path, body, origin string, auth bool) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, g.origin+path, strings.NewReader(body))
	r.Header.Set("Origin", origin)
	r.Header.Set("X-FlyCut", "1")
	r.Header.Set("Content-Type", "application/json")
	if auth {
		r.SetBasicAuth("flycut", g.password)
	}
	result := httptest.NewRecorder()
	g.ServeHTTP(result, r)
	return result
}
func TestNoConfig(t *testing.T) {
	g := newGateway(local, "", filepath.Join(t.TempDir(), "models.json"))
	if s := runRequest(g, "GET", "/api/models", "", "", false); s.Code != 200 || strings.TrimSpace(s.Body.String()) != "[]" {
		t.Fatal("expected empty")
	}
	if s := runRequest(g, "GET", "/", "", "", false); s.Code != 200 || !bytes.Contains(s.Body.Bytes(), []byte("data-gateway=\"true\"")) {
		t.Fatal("missing workbench")
	}
	for _, path := range []string{"/models.json", "/embed/instructions.txt", "/api/upload", "/../models.json"} {
		if runRequest(g, "GET", path, "", "", false).Code != 404 {
			t.Fatalf("served %s", path)
		}
	}
}
func TestOriginAndAccess(t *testing.T) {
	origin := "https://editor.example"
	g := newGateway(origin, "example-password-for-test", filepath.Join(t.TempDir(), "models.json"))
	if runRequest(g, "GET", "/api/models", "", "", false).Code != 401 {
		t.Fatal("anonymous")
	}
	if runRequest(g, "GET", "/api/models", "", "", true).Code != 200 {
		t.Fatal("auth")
	}
	if runRequest(g, "POST", "/api/plan", "{}", "https://foreign.example", true).Code != 403 {
		t.Fatal("cross origin")
	}
	if runRequest(g, "POST", "/api/plan", "{}", "", true).Code != 403 {
		t.Fatal("no origin")
	}
	r := httptest.NewRequest("GET", "https://foreign.example/api/models", nil)
	r.SetBasicAuth("flycut", g.password)
	w := httptest.NewRecorder()
	g.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatal("host")
	}
}
func TestRelay(t *testing.T) {
	const secret = "test-only-private-bearer"
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+secret || r.URL.Path != "/v1/chat/completions" {
			t.Error("invalid upstream request")
		}
		input, _ := io.ReadAll(r.Body)
		if !bytes.Contains(input, []byte("server-model")) || bytes.Contains(input, []byte("untrusted-host")) || !bytes.Contains(input, []byte("剪辑师")) {
			t.Error("unbound request")
		}
		jsonResponse(w, map[string]any{"debug": secret, "choices": []any{map[string]any{"message": map[string]any{"content": "{\"clips\":[{\"index\":1}]}"}}}})
	}))
	defer upstream.Close()
	path := filepath.Join(t.TempDir(), "models.json")
	config := fmt.Sprintf("{\"profiles\":[{\"id\":\"a\",\"label\":\"参考\",\"baseUrl\":\"%s/v1\",\"model\":\"server-model\",\"apiKey\":\"%s\"}]}", upstream.URL, secret)
	if err := os.WriteFile(path, []byte(config), 0600); err != nil {
		t.Fatal(err)
	}
	g := newGateway(local, "", path)
	public := runRequest(g, "GET", "/api/models", "", "", false)
	var entries []publicProfile
	if public.Code != 200 || strings.Contains(public.Body.String(), secret) || json.Unmarshal(public.Body.Bytes(), &entries) != nil || len(entries) != 1 || entries[0].Model != "server-model" {
		t.Fatal("bad public metadata")
	}
	send := func(rev string, content any) *httptest.ResponseRecorder {
		req, _ := json.Marshal(map[string]any{"id": "a", "revision": rev, "baseUrl": "https://untrusted-host.example", "content": content})
		return runRequest(g, "POST", "/api/plan", string(req), local, false)
	}
	input := "{\"candidates\":[{\"index\":1}]}"
	result := send(entries[0].Revision, input)
	if result.Code != 200 || strings.Contains(result.Body.String(), secret) || !strings.Contains(result.Body.String(), "clips") {
		t.Fatal("wrong forwarded result")
	}
	if send("old", input).Code != 409 {
		t.Fatal("stale selection")
	}
	if send(entries[0].Revision, []any{map[string]string{"type": "text", "text": input}, map[string]string{"type": "text", "text": "frame"}, map[string]any{"type": "image_url", "image_url": map[string]string{"url": "https://foreign.example/a"}}}).Code != 400 {
		t.Fatal("remote image URLs accepted")
	}
}
func TestBlankAndRejectedConfig(t *testing.T) {
	path := filepath.Join(t.TempDir(), "models.json")
	for i, data := range []string{"{\"profiles\":[{\"id\":\"model-1\",\"baseUrl\":\"\",\"model\":\"\",\"apiKey\":\"\"}]}", "{\"profiles\":[{\"id\":\"x\",\"model\":\"x\",\"baseUrl\":\"http://insecure.example\",\"apiKey\":\"secret\"}]}", "{"} {
		if err := os.WriteFile(path, []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
		list, err := readProfiles(path)
		if i == 0 && (err != nil || len(list) != 0) || i > 0 && err == nil {
			t.Fatal("invalid config handling")
		}
	}
}

func TestPrivateGateway(t *testing.T) {
	g := newGateway("https://192.0.2.10", strings.Repeat("d", 64), filepath.Join(t.TempDir(), "models.json"))
	h := privateHandler(g)
	for _, tc := range []struct {
		token, origin string
		want          int
	}{
		{"", "", 401},
		{"wrong", "", 401},
		{g.password, "https://wrong.example", 403},
		{g.password, g.origin, 200},
	} {
		r := httptest.NewRequest(http.MethodGet, g.origin+"/api/models", nil)
		// Client-supplied Basic credentials should never suffice on this network.
		r.SetBasicAuth("flycut", g.password)
		r.Header.Set("X-FlyCut-Internal", tc.token)
		r.Header.Set("Origin", tc.origin)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != tc.want || strings.Contains(w.Body.String(), g.password) {
			t.Fatalf("private endpoint: got %d, expected %d", w.Code, tc.want)
		}
	}
}
