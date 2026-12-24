// The optional Go gateway serves the editor and forwards constrained planning
// requests. Video decoding, feature extraction and rendering stay in the page.
package main

import (
	"bytes"
	"crypto/sha256"
	"crypto/subtle"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"
)

//go:embed embed/index.html
var page []byte

//go:embed embed/instructions.txt
var system string

type profile struct {
	ID      string
	Label   string
	Model   string
	BaseURL string
	APIKey  string
}

type publicProfile struct {
	ID       string `json:"id"`
	Revision string `json:"revision"`
	Label    string `json:"label"`
	Model    string `json:"model"`
	BaseURL  string `json:"baseUrl"`
}

func (p profile) public() publicProfile {
	u, _ := url.Parse(p.BaseURL)
	hash := sha256.Sum256([]byte(p.ID + "\x00" + p.BaseURL + "\x00" + p.Model))
	return publicProfile{p.ID, hex.EncodeToString(hash[:12]), p.Label, p.Model, u.Scheme + "://" + u.Host}
}

var validID = regexp.MustCompile("^[a-zA-Z0-9_-]{1,64}$")
var validModel = regexp.MustCompile("^[a-zA-Z0-9_./+=:@~-]{1,180}$")

func readProfiles(path string) ([]profile, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var config struct{ Profiles []profile }
	data = bytes.TrimPrefix(data, []byte{0xef, 0xbb, 0xbf})
	if len(data) > 512000 || json.Unmarshal(data, &config) != nil || len(config.Profiles) > 50 {
		return nil, errors.New("invalid models.json")
	}
	seen := make(map[string]bool)
	var result []profile
	for _, p := range config.Profiles {
		if p.Model == "" && p.APIKey == "" && p.BaseURL == "" && p.Label == "" {
			continue
		}
		p.BaseURL = strings.TrimSuffix(strings.TrimRight(strings.TrimSpace(p.BaseURL), "/"), "/chat/completions")
		u, err := url.Parse(p.BaseURL)
		if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" ||
			!(u.Scheme == "https" || u.Scheme == "http" && u.Hostname() == "127.0.0.1" && u.Port() != "") ||
			seen[p.ID] || !validID.MatchString(p.ID) || !validModel.MatchString(p.Model) ||
			len(p.APIKey) == 0 || len(p.APIKey) > 4096 || strings.ContainsAny(p.APIKey, "\r\n\t ") || len(p.Label) > 240 ||
			(len(p.APIKey) >= 8 && strings.Contains(p.ID+p.Label+p.Model+u.Host, p.APIKey)) {
			return nil, errors.New("check endpoint, ID, model and key in models.json")
		}
		seen[p.ID] = true
		result = append(result, p)
	}
	return result, nil
}

type gateway struct {
	origin, password, config string
	client                   *http.Client
	slots                    chan struct{}
}

func jsonResponse(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}
func failure(w http.ResponseWriter, status int) {
	http.Error(w, http.StatusText(status), status)
}
func (g *gateway) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; img-src data: blob:; media-src blob:; connect-src 'self' https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	if r.Host != strings.SplitN(g.origin, "://", 2)[1] || (r.Header.Get("Origin") != "" && r.Header.Get("Origin") != g.origin) {
		failure(w, 403)
		return
	}
	if g.password != "" {
		user, pass, ok := r.BasicAuth()
		if !ok || user != "flycut" || subtle.ConstantTimeCompare([]byte(pass), []byte(g.password)) != 1 {
			w.Header().Set("WWW-Authenticate", "Basic realm=\"FlyCut\"")
			failure(w, 401)
			return
		}
	}
	if r.URL.Path == "/" && (r.Method == "GET" || r.Method == "HEAD") {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Content-Length", strconv.Itoa(len(page)))
		if r.Method == "GET" {
			_, _ = w.Write(page)
		}
		return
	}
	if !(r.Method == "GET" && r.URL.Path == "/api/models" || r.Method == "POST" && r.URL.Path == "/api/plan") {
		failure(w, 404)
		return
	}
	profiles, err := readProfiles(g.config)
	if err != nil {
		failure(w, 503)
		return
	}
	if r.Method == "GET" {
		public := make([]publicProfile, 0, len(profiles))
		for _, p := range profiles {
			public = append(public, p.public())
		}
		jsonResponse(w, public)
		return
	}
	if r.Header.Get("X-FlyCut") != "1" || r.Header.Get("Origin") != g.origin || !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		failure(w, 403)
		return
	}
	select {
	case g.slots <- struct{}{}:
		defer func() { <-g.slots }()
	default:
		failure(w, 429)
		return
	}
	var job struct {
		ID, Revision string
		Content      json.RawMessage
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 2<<20))
	if err != nil || json.Unmarshal(data, &job) != nil || !validContent(job.Content) {
		failure(w, 400)
		return
	}
	for _, p := range profiles {
		if job.ID == p.ID && job.Revision == p.public().Revision {
			g.plan(w, r, p, job.Content)
			return
		}
	}
	failure(w, 409)
}

// Reject arbitrary URLs or extra image parameters. Only the browser's text
// timeline and a bounded number of embedded JPEG thumbnails are accepted.
func validContent(content json.RawMessage) bool {
	timeline := func(text string) bool {
		var input struct {
			Candidates  []json.RawMessage
			Instruction string
		}
		return len(text) < 64000 && json.Unmarshal([]byte(text), &input) == nil && len(input.Candidates) > 0 && len(input.Candidates) <= 40 && len(input.Instruction) <= 2400
	}
	var text string
	if json.Unmarshal(content, &text) == nil {
		return timeline(text)
	}
	var parts []struct {
		Type  string `json:"type"`
		Text  string `json:"text"`
		Image *struct {
			URL string `json:"url"`
		} `json:"image_url"`
	}
	dec := json.NewDecoder(bytes.NewReader(content))
	dec.DisallowUnknownFields()
	if dec.Decode(&parts) != nil || len(parts) > 25 || len(parts) < 3 || len(parts)%2 == 0 {
		return false
	}
	for i, p := range parts {
		if i == 0 {
			if p.Type != "text" || p.Image != nil || !timeline(p.Text) {
				return false
			}
		} else if i%2 == 1 {
			if p.Type != "text" || p.Image != nil || len(p.Text) > 60 {
				return false
			}
		} else if p.Type != "image_url" || p.Image == nil || p.Text != "" || len(p.Image.URL) > 200000 ||
			!strings.HasPrefix(p.Image.URL, "data:image/jpeg;base64,/9j/") {
			return false
		}
	}
	return true
}
func (g *gateway) plan(w http.ResponseWriter, r *http.Request, p profile, content json.RawMessage) {
	body, _ := json.Marshal(map[string]any{"model": p.Model, "stream": false,
		"messages": []any{map[string]any{"role": "system", "content": system}, map[string]any{"role": "user", "content": content}}})
	req, err := http.NewRequestWithContext(r.Context(), "POST", p.BaseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		failure(w, 502)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+p.APIKey)
	res, err := g.client.Do(req)
	if err != nil {
		failure(w, 502)
		return
	}
	defer res.Body.Close()
	if res.StatusCode == 429 {
		failure(w, 429)
		return
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		failure(w, 502)
		return
	}
	var result struct {
		Choices []struct{ Message struct{ Content string } }
	}
	answer, err := io.ReadAll(io.LimitReader(res.Body, 512001))
	if err != nil || len(answer) > 512000 || json.Unmarshal(answer, &result) != nil || len(result.Choices) == 0 {
		failure(w, 502)
		return
	}
	reply := result.Choices[0].Message.Content
	if len(reply) == 0 || len(reply) > 64000 || strings.Contains(reply, p.APIKey) {
		failure(w, 502)
		return
	}
	jsonResponse(w, map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": reply}}}})
}

func newGateway(origin, password, config string) *gateway {
	return &gateway{origin: origin, password: password, config: config, slots: make(chan struct{}, 3), client: &http.Client{
		Timeout: 55 * time.Second, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse },
	}}
}
func main() {
	if len(os.Args) == 3 && os.Args[1] == "container" {
		serveContainer(os.Args[2])
		return
	}
	binary, err := os.Executable()
	if err != nil {
		log.Fatal(err)
	}
	path := flag.String("models", filepath.Join(filepath.Dir(binary), "models.json"), "private model profiles")
	port := flag.Int("port", 32142, "loopback port")
	open := flag.Bool("open", runtime.GOOS == "windows", "open local workbench on Windows")
	flag.Parse()
	origin := strings.TrimRight(os.Getenv("FLYCUT_ORIGIN"), "/")
	password := os.Getenv("FLYCUT_PASSWORD")
	remote := origin != ""
	if remote {
		u, err := url.Parse(origin)
		if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || len(password) < 16 {
			log.Fatal("Use an HTTPS origin and a FLYCUT_PASSWORD of at least 16 bytes behind a reverse proxy.")
		}
	}
	if _, err := readProfiles(*path); err != nil {
		log.Fatal("请检查 models.json 的内容及读取权限")
	}
	listener, err := net.Listen("tcp", "127.0.0.1:"+strconv.Itoa(*port))
	if err != nil {
		log.Fatal(err)
	}
	if !remote {
		origin = "http://" + listener.Addr().String()
	}
	fmt.Println("FlyCut  " + origin + "/")
	fmt.Println("浏览器本地剪辑。关闭窗口或按 Ctrl+C 停止服务。")
	if *open && runtime.GOOS == "windows" && !remote {
		_ = exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", origin+"/").Start()
	}
	server := http.Server{Handler: newGateway(origin, password, *path), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 20 * time.Second, WriteTimeout: 75 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 32768}
	log.Fatal(server.Serve(listener))
}
