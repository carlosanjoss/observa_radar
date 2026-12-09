suppressPackageStartupMessages(library(jsonlite))
suppressPackageStartupMessages(library(quanteda))
suppressPackageStartupMessages(library(quanteda.textmodels))
p <- fromJSON(paste(readLines(file('stdin'), warn=FALSE), collapse='\n'), simplifyVector=TRUE)
set.seed(p$seed)
names(p$texts) <- p$units
x <- dfm(tokens(p$texts, what='fastestword'))
x <- dfm_trim(x, min_termfreq=1)
if (nfeat(x) < 2 || any(ntoken(x) == 0)) stop('Insufficient vocabulary')
if (p$method == 'wordscores') {
  y <- rep(NA_real_, length(p$units))
  names(y) <- p$units
  for (id in names(p$references)) y[id] <- as.numeric(p$references[[id]])
  fit <- textmodel_wordscores(x, y=y, scale='linear')
  estimates <- predict(fit, newdata=x)
  positions <- as.numeric(estimates)
} else {
  direction <- match(p$direction, p$units)
  fit <- if (length(direction) == 2) textmodel_wordfish(x, dir=direction) else textmodel_wordfish(x)
  positions <- as.numeric(fit$theta)
}
out <- list(positions=data.frame(unit=p$units, position=positions), versions=list(R=R.version.string, quanteda=as.character(packageVersion('quanteda')), quanteda.textmodels=as.character(packageVersion('quanteda.textmodels'))))
cat(toJSON(out, auto_unbox=TRUE, na='null', digits=15))
